//! Links with FiatLife (SCHEMA §4.1). FiatLife keeps which payment belongs to which business or
//! project; this app gives it their names, and shows a person the payments FiatLife lets them see.
//! Nothing FiatLife answers is stored, logged or searchable here.

use std::collections::HashMap;

use axum::extract::{Path, Query, State as AxState};
use axum::http::Method;
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use rusqlite::params_from_iter;
use rusqlite::types::Value as SqlValue;
use serde_json::{json, Value};

use homebrew_server::accounts::household_tx;
use homebrew_server::error::bad;
use homebrew_server::interop::ask_peer;
use homebrew_server::mcp::enc;
use homebrew_server::records::{self, parse_ref, Record};
use homebrew_server::routes::{Access, Ctx, RouteTable, Scope};
use homebrew_server::{ApiError, ApiResult, State};

use crate::rules::{self, fmt_money};

type Q = Query<HashMap<String, String>>;

const BANK: &str = "fiatlife";
/// What a payment can be linked to.
const TARGETS: &[&str] = &["company", "project"];
/// The most names one answer gives.
const MOST: usize = 100;

pub fn register(t: &mut RouteTable) {
    t.add(Method::GET, "/link-targets", Access::Token(Scope::Peer), targets_route);
    t.add(Method::GET, "/households/{slug}/payments", Access::Session, payments_route);
}

fn target(st: &State, r: &Record) -> Value {
    json!({
        "ref": st.ref_of(r.rtype, &r.id),
        "type": r.rtype,
        "name": r.str("name"),
        "detail": if r.rtype == "company" { r.str("service_type") } else { r.str("status") },
        "visibility": r.visibility,
        "url": format!("{}{}", st.cfg.public_url, crate::page_of(r.rtype, r)),
    })
}

/// `?type=company|project&q=`: what to pick from, by name. Or `?refs=`: the names behind up to 100
/// refs, leaving out what the key's person can't see.
async fn targets_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Query(q): Q) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let st = s.clone();
    let list = s
        .db
        .read(move |tx| -> ApiResult<Vec<Value>> {
            if let Some(refs) = q.get("refs") {
                let refs: Vec<(&str, &str, &str)> = refs.split(',').map(parse_ref).collect::<Option<_>>().filter(|l: &Vec<_>| l.len() <= MOST).ok_or(ApiError::BadRequest(bad::REFS))?;
                let mut out = vec![];
                for (app, t, id) in refs {
                    if app != st.app.name || !TARGETS.contains(&t) {
                        continue;
                    }
                    let rt = st.app.record(t).ok_or(ApiError::NotFound)?;
                    if let Some(r) = records::load(tx, rt, id)? {
                        if records::can_see(tx, &caller, &r)? {
                            out.push(target(&st, &r));
                        }
                    }
                }
                return Ok(out);
            }
            let t = q.get("type").filter(|t| TARGETS.contains(&t.as_str())).ok_or_else(|| ApiError::Validation("type".into()))?;
            let rt = st.app.record(t).ok_or(ApiError::NotFound)?;
            let (vis, vp) = records::visible_clause(&caller);
            let mut p = vec![SqlValue::Text(q.get("q").map(|x| x.trim().to_lowercase()).unwrap_or_default())];
            p.extend(vp);
            let cols = rt.select_cols().split(", ").map(|c| format!("r.{c}")).collect::<Vec<_>>().join(", ");
            let sql = format!(
                "SELECT {cols} FROM {} r WHERE r.deleted_utc IS NULL AND r.is_archived = 0 AND instr(lower(r.name), ?) > 0 AND {vis} ORDER BY lower(r.name), r.id LIMIT {MOST}",
                rt.table
            );
            let rows: Vec<Record> = tx.prepare(&sql)?.query_map(params_from_iter(p), |r| records::row_to_record(rt, r))?.collect::<Result<_, _>>()?;
            Ok(rows.iter().map(|r| target(&st, r)).collect())
        })
        .await?;
    Ok(Json(json!({"targets": list})).into_response())
}

/// `?ref=`: the payments FiatLife has linked to a business or project the caller can see, as FiatLife
/// answers their own key. `status` is `ok`, or why there are none to show.
async fn payments_route(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path(slug): Path<String>, Query(q): Q) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let user = caller.user_id.clone();
    let st = s.clone();
    let rec = s
        .db
        .read(move |tx| -> ApiResult<Record> {
            let h = household_tx(tx, &caller, &slug)?;
            let (app, t, id) = q.get("ref").and_then(|r| parse_ref(r)).ok_or(ApiError::BadRequest(bad::REF))?;
            let rt = st.app.record(t).filter(|_| app == st.app.name && TARGETS.contains(&t)).ok_or(ApiError::NotFound)?;
            records::visible_in(tx, &caller, &h, rt, id)
        })
        .await?;
    let path = format!("/api/v1/linked-payments?ref={}", enc(&s.ref_of(rec.rtype, &rec.id)));
    let got = match ask_peer(&s, &user, BANK, &path).await {
        Ok(v) => read(&v),
        Err(e) => return Ok(Json(json!({"status": e.as_str()})).into_response()),
    };
    let Some((mut out, total)) = got else {
        return Ok(Json(json!({"status": "unavailable"})).into_response());
    };
    let budget = rec.str("budget_amount");
    let currency = rec.str("currency");
    out["budget"] = json!(budget.map(|a| json!({"amount": a, "currency": currency})));
    // FiatLife counts dollars. No currency is the household's own, which the page knows.
    let left = budget.filter(|_| currency.is_none_or(|c| c == "USD")).and_then(rules::money).map(|b| fmt_money(b - total));
    out["left"] = json!(left);
    Ok(Json(out).into_response())
}

/// FiatLife's answer with only what the page shows, or `None` for something that isn't one.
fn read(v: &Value) -> Option<(Value, i128)> {
    let total = rules::money(v["total"].as_str()?)?;
    let mut list = vec![];
    for p in v["payments"].as_array()? {
        let amount = p["amount"].as_str().filter(|a| rules::money(a).is_some())?;
        let url = p["url"].as_str().filter(|u| url::Url::parse(u).is_ok_and(|u| matches!(u.scheme(), "http" | "https")));
        list.push(json!({"id": p["id"].as_str()?, "date": p["date"].as_str()?, "payee": p["payee"].as_str()?, "amount": amount, "pending": p["pending"] == true, "url": url}));
    }
    let v = json!({"status": "ok", "payments": list, "total": v["total"], "count": v["count"].as_u64()?, "first_date": v["first_date"].as_str()});
    Some((v, total))
}
