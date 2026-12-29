//! CypherLog's own read routes (SCHEMA §3.2). Each is computed only from records the caller can
//! see (B §16 rule 2).

use std::collections::HashMap;

use axum::extract::{Path, Query, State as AxState};
use axum::http::Method;
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use rusqlite::types::Value as SqlValue;
use rusqlite::{params_from_iter, Transaction};
use serde_json::{json, Value};

use homebrew_server::accounts::household_tx;
use homebrew_server::auth::Caller;
use homebrew_server::records::{self, Record};
use homebrew_server::routes::{Access, Ctx, RouteTable, Scope};
use homebrew_server::{ApiError, ApiResult, State};

use crate::cards::{covered, subject_of};
use crate::rules::{self, fmt_money};
use crate::types::{count_visible, material_sums, one_visible, title_of, visible_record};

type Q = Query<HashMap<String, String>>;

pub fn register(t: &mut RouteTable) {
    t.add(Method::GET, "/households/{slug}/maintenance/due", Access::Token(Scope::Read), due_route);
    t.add(Method::GET, "/households/{slug}/warranties/expiring", Access::Token(Scope::Read), expiring_route);
    t.add(Method::GET, "/households/{slug}/projects/{id}/summary", Access::Token(Scope::Read), summary_route);
    t.add(Method::GET, "/households/{slug}/history", Access::Token(Scope::Read), history_route);
    t.add(Method::GET, "/households/{slug}/utility-readings/summary", Access::Token(Scope::Read), utility_summary_route);
}

/// `within_days` in `[0, max]`, default `def`; anything else is a validation error.
fn days(q: &HashMap<String, String>, def: i64, max: i64) -> ApiResult<i64> {
    match q.get("within_days") {
        None => Ok(def),
        Some(v) => v.parse::<i64>().ok().filter(|n| (0..=max).contains(n)).ok_or(ApiError::Validation("within_days".into())),
    }
}

fn shift(today: &str, n: i64) -> String {
    rules::parse_date(today)
        .and_then(|d| d.checked_add(time::Duration::days(n)))
        .map(rules::fmt_date)
        .unwrap_or_else(|| today.to_string())
}

fn days_between(from: &str, to: &str) -> Option<i64> {
    Some((rules::parse_date(to)? - rules::parse_date(from)?).whole_days())
}

/// Live, unarchived rows of `table` the caller can see, matching `cond`.
fn visible_rows(tx: &Transaction<'_>, st: &State, caller: &Caller, t: &str, cond: &str, args: Vec<SqlValue>, order: &str) -> ApiResult<Vec<Record>> {
    let rt = st.app.record(t).ok_or(ApiError::NotFound)?;
    let (vis, vp) = records::visible_clause(caller);
    let mut p = args;
    p.extend(vp);
    let cols = rt.select_cols().split(", ").map(|c| format!("r.{c}")).collect::<Vec<_>>().join(", ");
    let sql = format!("SELECT {cols} FROM {} r WHERE r.deleted_utc IS NULL AND ({cond}) AND {vis} ORDER BY {order}", rt.table);
    let mut stmt = tx.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(p), |r| records::row_to_record(rt, r))?.collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

/// The maintenance due within the window, as `/maintenance/due` and the daily scan see it.
pub fn due_for(tx: &Transaction<'_>, st: &State, caller: &Caller, household_id: &str, until: &str, property: Option<&str>) -> ApiResult<Vec<Record>> {
    let mut cond = "r.household_id = ? AND r.is_archived = 0 AND r.next_due_date IS NOT NULL AND r.next_due_date <= ?".to_string();
    let mut args = vec![SqlValue::Text(household_id.into()), SqlValue::Text(until.into())];
    if let Some(p) = property {
        cond.push_str(" AND (r.item_id IN (SELECT id FROM items WHERE property_id = ?) OR r.feature_id IN (SELECT id FROM features WHERE property_id = ?))");
        args.push(SqlValue::Text(p.to_ascii_lowercase()));
        args.push(SqlValue::Text(p.to_ascii_lowercase()));
    }
    visible_rows(tx, st, caller, "maintenance", &cond, args, "r.next_due_date, r.id")
}

async fn due_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path(slug): Path<String>, Query(q): Q) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let within = days(&q, 30, 366)?;
    let st = s.clone();
    let v = s
        .db
        .read(move |tx| -> ApiResult<Value> {
            let h = household_tx(tx, &caller, &slug)?;
            let today = st.today();
            let until = shift(&today, within);
            let rows = due_for(tx, &st, &caller, &h.id, &until, q.get("property_id").map(String::as_str))?;
            let mut out = vec![];
            for r in rows {
                let due = r.str("next_due_date").unwrap_or("").to_string();
                let subject = subject_of(tx, &st, &caller, &r)?.map(|(t, rec)| json!({"ref": st.ref_of(t, &rec.id), "title": title_of(&rec)}));
                out.push(json!({
                    "ref": st.ref_of("maintenance", &r.id),
                    "id": r.id,
                    "description": r.str("description"),
                    "care_type": r.str("care_type"),
                    "subject": subject,
                    "next_due_date": due,
                    "days_until": days_between(&today, &due),
                    "last_completed_date": one_visible(tx, &caller, "max(r.completed_date)", "completions", "r.maintenance_id = ?", &[&r.id])?,
                }));
            }
            Ok(json!({"due": out}))
        })
        .await?;
    Ok(Json(v).into_response())
}

/// A warranty's effective end: the later of `end_date` and `extended_end_date`.
fn effective_end(r: &Record) -> Option<String> {
    match (r.str("end_date"), r.str("extended_end_date")) {
        (Some(a), Some(b)) => Some(if b > a { b } else { a }.to_string()),
        (a, b) => a.or(b).map(str::to_string),
    }
}

/// Live, unarchived, non-lifetime warranties the caller can see ending in `[from, until]`.
pub fn expiring_for(tx: &Transaction<'_>, st: &State, caller: &Caller, household_id: &str, from: &str, until: &str) -> ApiResult<Vec<(Record, String)>> {
    let rows = visible_rows(
        tx,
        st,
        caller,
        "warranty",
        "r.household_id = ? AND r.is_archived = 0 AND r.is_lifetime = 0 AND (r.end_date IS NOT NULL OR r.extended_end_date IS NOT NULL)",
        vec![SqlValue::Text(household_id.into())],
        "r.id",
    )?;
    let mut out: Vec<(Record, String)> = rows
        .into_iter()
        .filter_map(|r| {
            let e = effective_end(&r)?;
            (e.as_str() >= from && e.as_str() <= until).then_some((r, e))
        })
        .collect();
    out.sort_by(|a, b| a.1.cmp(&b.1).then(a.0.id.cmp(&b.0.id)));
    Ok(out)
}

async fn expiring_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path(slug): Path<String>, Query(q): Q) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let within = days(&q, 60, 730)?;
    let st = s.clone();
    let v = s
        .db
        .read(move |tx| -> ApiResult<Value> {
            let h = household_tx(tx, &caller, &slug)?;
            let today = st.today();
            let rows = expiring_for(tx, &st, &caller, &h.id, &shift(&today, -30), &shift(&today, within))?;
            let mut out = vec![];
            for (r, end) in rows {
                let covers: Vec<Value> = covered(tx, &st, &caller, &r)?.into_iter().map(|(rf, t)| json!({"ref": rf, "title": t})).collect();
                out.push(json!({
                    "ref": st.ref_of("warranty", &r.id),
                    "id": r.id,
                    "name": r.str("name"),
                    "end_date": end,
                    "days_until": days_between(&today, &end),
                    "covers": covers,
                }));
            }
            Ok(json!({"expiring": out}))
        })
        .await?;
    Ok(Json(v).into_response())
}

async fn summary_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path((slug, id)): Path<(String, String)>) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let st = s.clone();
    let v = s
        .db
        .read(move |tx| -> ApiResult<Value> {
            let h = household_tx(tx, &caller, &slug)?;
            let rt = st.app.record("project").ok_or(ApiError::NotFound)?;
            let p = records::visible_in(tx, &caller, &h, rt, &id)?;
            let (planned, spent, by) = material_sums(tx, &caller, &p.id)?;
            let budget = p.str("budget_amount").map(|a| json!({"amount": a, "currency": p.str("currency")}));
            // What's left is only stated in the budget's own currency, never converted.
            let remaining = p.str("budget_amount").and_then(rules::money).map(|b| {
                let key = p.str("currency").unwrap_or("default");
                fmt_money(b - spent.0.get(key).copied().unwrap_or(0))
            });
            let entries = count_visible(tx, &caller, "project_entries", "r.project_id = ?", &[&p.id])?;
            Ok(json!({
                "ref": st.ref_of("project", &p.id),
                "budget": budget,
                "planned": planned.to_json(),
                "spent": spent.to_json(),
                "remaining": remaining,
                "by_category": by.iter().map(|(c, pl, sp)| json!({"category": c, "planned": pl.to_json(), "spent": sp.to_json()})).collect::<Vec<_>>(),
                "tasks": {
                    "open": count_visible(tx, &caller, "tasks", "r.project_id = ? AND r.is_completed = 0", &[&p.id])?,
                    "done": count_visible(tx, &caller, "tasks", "r.project_id = ? AND r.is_completed = 1", &[&p.id])?,
                },
                "entries": entries,
                "last_entry_date": one_visible(tx, &caller, "max(r.entry_date)", "project_entries", "r.project_id = ?", &[&p.id])?,
            }))
        })
        .await?;
    Ok(Json(v).into_response())
}

fn brief(st: &State, r: &Record, date: Option<&str>) -> Value {
    json!({"ref": st.ref_of(r.rtype, &r.id), "title": title_of(r), "date": date})
}

async fn history_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path(slug): Path<String>, Query(q): Q) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let r = q.get("ref").cloned().ok_or(ApiError::BadRequest(homebrew_server::error::bad::REF))?;
    let st = s.clone();
    let v = s
        .db
        .read(move |tx| -> ApiResult<Value> {
            let h = household_tx(tx, &caller, &slug)?;
            let (app, t, id) = records::parse_ref(&r).ok_or(ApiError::BadRequest(homebrew_server::error::bad::REF))?;
            if app != st.app.name || !["item", "vehicle", "feature", "pet"].contains(&t) {
                return Err(ApiError::NotFound);
            }
            let rec = visible_record(tx, &st, &caller, t, &id.to_ascii_lowercase())?.ok_or(ApiError::NotFound)?;
            if rec.household_id != h.id {
                return Err(ApiError::NotFound);
            }
            let rref = st.ref_of(t, &rec.id);
            let mut maintenance = vec![];
            let col = format!("{t}_id");
            for m in visible_rows(tx, &st, &caller, "maintenance", &format!("r.{col} = ?"), vec![SqlValue::Text(rec.id.clone())], "r.created_utc DESC, r.id DESC")? {
                let comps: Vec<Value> = visible_rows(
                    tx,
                    &st,
                    &caller,
                    "completion",
                    "r.maintenance_id = ?",
                    vec![SqlValue::Text(m.id.clone())],
                    "r.completed_date DESC, r.id DESC",
                )?
                .iter()
                .map(|c| brief(&st, c, c.str("completed_date")))
                .collect();
                let mut b = brief(&st, &m, m.str("next_due_date"));
                b["completions"] = Value::Array(comps);
                maintenance.push(b);
            }
            let warranties: Vec<Value> = visible_rows(
                tx,
                &st,
                &caller,
                "warranty",
                "r.id IN (SELECT from_id FROM record_links WHERE from_type = 'warranty' AND relation = 'covers' AND to_ref = ?)",
                vec![SqlValue::Text(rref.clone())],
                "COALESCE(r.end_date, '') DESC, r.id DESC",
            )?
            .iter()
            .map(|w| brief(&st, w, w.str("end_date")))
            .collect();
            let mut stmt = tx.prepare("SELECT to_ref FROM record_links WHERE from_type = ?1 AND from_id = ?2 AND relation = 'bill' ORDER BY created_utc DESC, id DESC")?;
            let bills: Vec<Value> = stmt
                .query_map([t, rec.id.as_str()], |row| row.get::<_, String>(0))?
                .collect::<Result<Vec<_>, _>>()?
                .into_iter()
                .map(|r| json!({"ref": r}))
                .collect();
            let vet_visits: Vec<Value> = if t == "pet" {
                visible_rows(tx, &st, &caller, "vet_visit", "r.pet_id = ?", vec![SqlValue::Text(rec.id.clone())], "r.visit_date DESC, r.id DESC")?
                    .iter()
                    .map(|v| brief(&st, v, v.str("visit_date")))
                    .collect()
            } else {
                vec![]
            };
            Ok(json!({
                "ref": rref,
                "maintenance": maintenance,
                "warranties": warranties,
                "bills": bills,
                "vet_visits": vet_visits,
            }))
        })
        .await?;
    Ok(Json(v).into_response())
}

fn round_n(v: f64, places: i32) -> f64 {
    let factor = 10_f64.powi(places);
    (v * factor).round() / factor
}

fn billing_days(rec: &Record) -> i64 {
    match (rec.str("period_start"), rec.str("period_end")) {
        (Some(a), Some(b)) => days_between(a, b).unwrap_or(1).max(1),
        _ => 1,
    }
}

fn daily_usage_of(rec: &Record) -> f64 {
    let usage = rec.fields.get("usage_amount").and_then(Value::as_f64).unwrap_or(0.0);
    usage / billing_days(rec) as f64
}

fn pct_change(current: f64, baseline: f64) -> Option<f64> {
    if baseline <= 0.0 {
        return None;
    }
    Some(round_n((current - baseline) / baseline * 100.0, 1))
}

async fn utility_summary_route(
    AxState(s): AxState<State>,
    Extension(ctx): Extension<Ctx>,
    Path(slug): Path<String>,
    Query(q): Q,
) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let months: i64 = match q.get("months") {
        None => 12,
        Some(v) => v.parse::<i64>().ok().filter(|n| (1..=60).contains(n)).ok_or(ApiError::Validation("months".into()))?,
    };
    let utility_type_filter = match q.get("utility_type") {
        None => None,
        Some(u) if crate::types::UTILITY_TYPES.contains(&u.as_str()) => Some(u.clone()),
        Some(_) => return Err(ApiError::Validation("utility_type".into())),
    };
    let property_filter = q.get("property_id").map(|p| p.to_ascii_lowercase());
    let st = s.clone();
    let v = s
        .db
        .read(move |tx| -> ApiResult<Value> {
            let h = household_tx(tx, &caller, &slug)?;
            let today = st.today();
            let cutoff = rules::parse_date(&today)
                .and_then(|d| rules::add_months(d, -months))
                .map(rules::fmt_date)
                .unwrap_or_else(|| today.clone());

            let mut cond = "r.household_id = ? AND r.is_archived = 0".to_string();
            let mut args = vec![SqlValue::Text(h.id.clone())];
            if let Some(ref ut) = utility_type_filter {
                cond.push_str(" AND r.utility_type = ?");
                args.push(SqlValue::Text(ut.clone()));
            }
            if let Some(ref pid) = property_filter {
                cond.push_str(" AND r.property_id = ?");
                args.push(SqlValue::Text(pid.clone()));
            }
            let rows = visible_rows(tx, &st, &caller, "utility_reading", &cond, args, "r.utility_type, r.period_end DESC, r.id DESC")?;

            let mut grouped: std::collections::BTreeMap<String, Vec<Record>> = std::collections::BTreeMap::new();
            for row in rows {
                let ut = row.str("utility_type").unwrap_or("other").to_string();
                grouped.entry(ut).or_default().push(row);
            }

            let mut utilities = vec![];
            for (ut, list) in grouped {
                let latest = &list[0];
                let unit = latest.str("unit").unwrap_or("other");
                let latest_days = billing_days(latest);
                let latest_usage = latest.fields.get("usage_amount").and_then(Value::as_f64).unwrap_or(0.0);
                let latest_daily = latest_usage / latest_days as f64;

                let mut total_cost = rules::Sums::default();
                let mut total_usage = 0.0_f64;
                let mut total_days = 0_i64;
                let mut reading_count = 0_usize;
                for r in &list {
                    let end = r.str("period_end").unwrap_or("");
                    if end >= cutoff.as_str() {
                        reading_count += 1;
                        total_cost.add(r.str("bill_amount"), r.str("currency"));
                        if r.str("unit") == Some(unit) {
                            total_usage += r.fields.get("usage_amount").and_then(Value::as_f64).unwrap_or(0.0);
                            total_days += billing_days(r);
                        }
                    }
                }
                let avg_daily_usage = if total_days > 0 { round_n(total_usage / total_days as f64, 2) } else { 0.0 };
                let effective_unit_rate = if total_usage > 0.0 {
                    Value::Object(
                        total_cost
                            .0
                            .iter()
                            .map(|(cur, amount)| (cur.clone(), json!(format!("{:.4}", (*amount as f64 / 100_000_000.0) / total_usage))))
                            .collect(),
                    )
                } else {
                    json!({})
                };

                let same_unit: Vec<&Record> = list.iter().filter(|r| r.str("unit") == Some(unit)).collect();
                let previous_period_daily_pct = same_unit.get(1).and_then(|prev| pct_change(latest_daily, daily_usage_of(prev)));

                let yoy_daily_pct = latest
                    .str("period_end")
                    .and_then(rules::parse_date)
                    .and_then(|d| rules::add_months(d, -12))
                    .map(rules::fmt_date)
                    .and_then(|target| {
                        same_unit
                            .iter()
                            .skip(1)
                            .filter_map(|cand| {
                                let cand_end = cand.str("period_end")?;
                                let diff = days_between(&target, cand_end)?.abs();
                                (diff <= 45).then_some((diff, *cand))
                            })
                            .min_by_key(|(diff, _)| *diff)
                            .and_then(|(_, cand)| pct_change(latest_daily, daily_usage_of(cand)))
                    });

                utilities.push(json!({
                    "utility_type": ut,
                    "unit": unit,
                    "reading_count": reading_count,
                    "total_usage": round_n(total_usage, 2),
                    "total_days": total_days,
                    "avg_daily_usage": avg_daily_usage,
                    "total_cost": total_cost.to_json(),
                    "effective_unit_rate": effective_unit_rate,
                    "latest": {
                        "ref": st.ref_of("utility_reading", &latest.id),
                        "id": latest.id,
                        "period_start": latest.str("period_start"),
                        "period_end": latest.str("period_end"),
                        "days": latest_days,
                        "usage_amount": latest_usage,
                        "daily_usage": round_n(latest_daily, 2),
                        "unit": unit,
                        "bill_amount": latest.str("bill_amount"),
                        "currency": latest.str("currency"),
                        "unit_rate": latest.str("unit_rate"),
                        "is_estimated": latest.fields.get("is_estimated").and_then(Value::as_bool).unwrap_or(false),
                        "company_id": latest.str("company_id"),
                    },
                    "previous_period_daily_pct": previous_period_daily_pct,
                    "yoy_daily_pct": yoy_daily_pct,
                }));
            }

            Ok(json!({
                "months": months,
                "as_of": today,
                "utilities": utilities,
            }))
        })
        .await?;
    Ok(Json(v).into_response())
}
