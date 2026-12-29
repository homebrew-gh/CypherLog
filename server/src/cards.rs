//! Cards (SCHEMA §4). Every count, sum, date and title from another record comes only from
//! records the caller can see (B §16 rule 2).

use rusqlite::Transaction;

use homebrew_server::auth::Caller;
use homebrew_server::records::{CardParts, Record};
use homebrew_server::State;

use crate::types::{count_visible, material_sums, one_visible, title_of, visible_record};

const MAX: usize = 140;

fn cut(s: &str) -> String {
    if s.chars().count() <= MAX {
        return s.to_string();
    }
    let mut out: String = s.chars().take(MAX - 1).collect();
    out.push('…');
    out
}

fn join(parts: &[Option<&str>]) -> Option<String> {
    let v: Vec<&str> = parts.iter().flatten().copied().filter(|x| !x.trim().is_empty()).collect();
    if v.is_empty() {
        None
    } else {
        Some(v.join(" · "))
    }
}

fn first_line(s: Option<&str>) -> Option<String> {
    s.and_then(|b| b.lines().find(|l| !l.trim().is_empty())).map(|l| l.trim().to_string())
}

fn dash(v: Option<String>) -> String {
    v.unwrap_or_else(|| "—".into())
}

fn money(amount: Option<&str>, currency: Option<&str>) -> Option<String> {
    amount.map(|a| match currency {
        Some(c) => format!("{a} {c}"),
        None => a.to_string(),
    })
}

fn trim_float(v: f64) -> String {
    let s = format!("{v:.2}");
    let s = s.trim_end_matches('0');
    s.trim_end_matches('.').to_string()
}

fn fig(label: &str, value: impl Into<String>) -> (String, String) {
    (label.to_string(), value.into())
}

/// The next visible due date among a subject's schedules.
fn next_maintenance(tx: &Transaction<'_>, caller: &Caller, col: &str, id: &str) -> rusqlite::Result<Option<String>> {
    one_visible(tx, caller, "min(r.next_due_date)", "maintenance", &format!("r.{col} = ? AND r.is_archived = 0"), &[id])
}

/// "until <date>", "lifetime", "expired" or "—", from the visible warranties covering `r`.
fn warranty_status(tx: &Transaction<'_>, st: &State, caller: &Caller, rtype: &str, id: &str, today: &str) -> rusqlite::Result<String> {
    let r = st.ref_of(rtype, id);
    let cond = "r.id IN (SELECT from_id FROM record_links WHERE from_type = 'warranty' AND relation = 'covers' AND to_ref = ?)";
    if count_visible(tx, caller, "warranties", &format!("{cond} AND r.is_lifetime = 1"), &[&r])? > 0 {
        return Ok("lifetime".into());
    }
    let end = one_visible(tx, caller, "max(max(COALESCE(r.end_date, ''), COALESCE(r.extended_end_date, '')))", "warranties", cond, &[&r])?;
    Ok(match end.filter(|e| !e.is_empty()) {
        None => "—".into(),
        Some(e) if e.as_str() < today => "expired".into(),
        Some(e) => format!("until {e}"),
    })
}

pub fn card(tx: &Transaction<'_>, st: &State, caller: &Caller, t: &str, rec: &Record) -> rusqlite::Result<CardParts> {
    let g = |k: &str| rec.str(k);
    let today = st.today();
    let parent_title = |pt: &str, col: &str| -> rusqlite::Result<Option<String>> {
        Ok(match g(col) {
            Some(pid) => visible_record(tx, st, caller, pt, pid)?.map(|p| title_of(&p)),
            None => None,
        })
    };
    let id = rec.id.as_str();
    let mut c = CardParts { title: title_of(rec), icon: Some(t.to_string()), ..Default::default() };
    match t {
        "property" => {
            let rooms = count_visible(tx, caller, "rooms", "r.property_id = ?", &[id])?;
            c.summary = g("address").map(str::to_string).or(Some(format!("{rooms} rooms")));
            c.figures = vec![
                fig("Rooms", rooms.to_string()),
                fig("Items", count_visible(tx, caller, "items", "r.property_id = ? AND r.is_archived = 0", &[id])?.to_string()),
                fig(
                    "Open projects",
                    count_visible(tx, caller, "projects", "r.property_id = ? AND r.status <> 'completed' AND r.is_archived = 0", &[id])?.to_string(),
                ),
            ];
        }
        "room" => {
            c.summary = parent_title("property", "property_id")?;
            c.figures = vec![fig("Items", count_visible(tx, caller, "items", "r.room_id = ? AND r.is_archived = 0", &[id])?.to_string())];
        }
        "feature" => {
            c.summary = parent_title("property", "property_id")?;
            c.figures = vec![fig(
                "Maintenance tasks",
                count_visible(tx, caller, "maintenance", "r.feature_id = ? AND r.is_archived = 0", &[id])?.to_string(),
            )];
        }
        "item" => {
            let room = parent_title("room", "room_id")?;
            c.summary = join(&[g("manufacturer"), room.as_deref()]);
            c.icon = Some(g("category").unwrap_or("appliance").to_string());
            c.date = g("purchase_date").map(str::to_string);
            c.figures = vec![
                fig("Next maintenance", dash(next_maintenance(tx, caller, "item_id", id)?)),
                fig("Warranty", warranty_status(tx, st, caller, "item", id, &today)?),
            ];
        }
        "vehicle" => {
            let ymm = join(&[g("year"), g("make"), g("model")]).map(|s| s.replace(" · ", " "));
            c.summary = join(&[ymm.as_deref(), g("vehicle_type")]);
            c.date = g("purchase_date").map(str::to_string);
            let num = |k: &str| rec.fields.get(k).and_then(serde_json::Value::as_f64);
            let reading = match (num("mileage"), num("engine_hours"), num("hobbs_time")) {
                (Some(m), _, _) => fig("Mileage", format!("{m}")),
                (None, Some(h), _) => fig("Engine hours", format!("{h}")),
                (None, None, Some(h)) => fig("Hobbs time", format!("{h}")),
                _ => fig("Mileage", "—"),
            };
            c.figures = vec![reading, fig("Next maintenance", dash(next_maintenance(tx, caller, "vehicle_id", id)?))];
        }
        "company" => {
            c.summary = g("service_type").map(str::to_string);
            c.figures = vec![
                fig("Work logs", count_visible(tx, caller, "work_logs", "r.company_id = ?", &[id])?.to_string()),
                fig("Last work", dash(one_visible(tx, caller, "max(r.date_end)", "work_logs", "r.company_id = ?", &[id])?)),
            ];
        }
        "work_log" => {
            let company = parent_title("company", "company_id")?;
            let amount = money(g("total_amount"), g("currency"));
            c.summary = join(&[company.as_deref(), amount.as_deref()]);
            c.date = g("date_end").map(str::to_string);
            c.figures = vec![fig("Total", dash(amount))];
        }
        "maintenance" => {
            let subject = subject_title(tx, st, caller, rec)?;
            let is_log_only = rec.fields.get("is_log_only").and_then(serde_json::Value::as_bool).unwrap_or(false);
            let every = if is_log_only {
                "log only".to_string()
            } else {
                let mut parts = Vec::new();
                if let (Some(fv), Some(fu)) = (
                    rec.fields.get("frequency_value").and_then(serde_json::Value::as_i64),
                    g("frequency_unit"),
                ) {
                    parts.push(format!("every {fv} {fu}"));
                }
                if let (Some(iv), Some(uu)) = (
                    rec.fields.get("usage_interval").and_then(serde_json::Value::as_f64),
                    g("usage_unit"),
                ) {
                    let formatted = if iv.fract() == 0.0 {
                        format!("{iv:.0}")
                    } else {
                        format!("{iv}")
                    };
                    parts.push(format!("every {formatted} {uu}"));
                }
                if parts.is_empty() {
                    "log only".to_string()
                } else {
                    parts.join(" · ")
                }
            };
            c.summary = join(&[subject.as_deref(), Some(&every)]);
            c.date = g("next_due_date").map(str::to_string);
            c.figures = vec![
                fig("Next due", dash(g("next_due_date").map(str::to_string))),
                fig("Last done", dash(one_visible(tx, caller, "max(r.completed_date)", "completions", "r.maintenance_id = ?", &[id])?)),
            ];
        }
        "completion" => {
            c.title = parent_title("maintenance", "maintenance_id")?.unwrap_or_default();
            c.summary = g("completed_date").map(|d| format!("done {d}"));
            c.date = g("completed_date").map(str::to_string);
            if let Some(cost) = money(g("cost_amount"), g("currency")) {
                c.figures = vec![fig("Cost", cost)];
            }
        }
        "warranty" => {
            let lifetime = rec.fields.get("is_lifetime").and_then(serde_json::Value::as_bool).unwrap_or(false);
            let ends = if lifetime {
                "lifetime".to_string()
            } else {
                g("end_date").map(|e| format!("until {e}")).unwrap_or_else(|| "no end date".into())
            };
            let covered = first_covered(tx, st, caller, rec)?.or(g("covered_item_name").map(str::to_string));
            c.summary = join(&[Some(&ends), covered.as_deref()]);
            c.date = g("end_date").map(str::to_string);
            c.figures = vec![fig("Ends", if lifetime { "lifetime".into() } else { dash(g("end_date").map(str::to_string)) })];
            if let Some(x) = g("extended_end_date") {
                c.figures.push(fig("Extended until", x));
            }
        }
        "pet" => {
            c.summary = join(&[g("pet_type"), g("breed")]);
            c.date = g("birth_date").map(str::to_string);
            let last = one_visible(tx, caller, "max(r.visit_date)", "vet_visits", "r.pet_id = ?", &[id])?;
            let last = match (last, g("last_vet_visit")) {
                (Some(a), Some(b)) => Some(if a.as_str() > b { a } else { b.to_string() }),
                (a, b) => a.or(b.map(str::to_string)),
            };
            c.figures = vec![
                fig("Last vet visit", dash(last)),
                fig(
                    "Next follow-up",
                    dash(one_visible(tx, caller, "min(r.follow_up_date)", "vet_visits", "r.pet_id = ? AND r.follow_up_date >= ?", &[id, &today])?),
                ),
                fig("Next care", dash(next_maintenance(tx, caller, "pet_id", id)?)),
            ];
        }
        "vet_visit" => {
            let pet = parent_title("pet", "pet_id")?;
            c.title = join(&[g("visit_type").map(|v| v.replace('_', " ")).as_deref(), pet.as_deref()]).unwrap_or_default();
            c.summary = g("reason").map(str::to_string);
            c.date = g("visit_date").map(str::to_string);
            if let Some(cost) = money(g("cost_amount"), g("currency")) {
                c.figures = vec![fig("Cost", cost)];
            }
        }
        "project" => {
            let all = count_visible(tx, caller, "tasks", "r.project_id = ?", &[id])?;
            let done = count_visible(tx, caller, "tasks", "r.project_id = ? AND r.is_completed = 1", &[id])?;
            let status = g("status").map(|s| s.replace('_', " "));
            c.summary = join(&[status.as_deref(), Some(&format!("{done}/{all} tasks"))]);
            c.date = g("start_date").map(str::to_string);
            let (_, spent, _) = material_sums(tx, caller, id)?;
            let budget = money(g("budget_amount"), g("currency"));
            let left = match g("budget_amount").and_then(crate::rules::money) {
                Some(b) => {
                    let key = g("currency").unwrap_or("default");
                    let others = spent.0.keys().any(|k| k != key);
                    if others {
                        "—".to_string()
                    } else {
                        let v = b - spent.0.get(key).copied().unwrap_or(0);
                        money(Some(&crate::rules::fmt_money(v)), g("currency")).unwrap_or_default()
                    }
                }
                None => "—".into(),
            };
            c.figures = vec![fig("Budget", dash(budget)), fig("Spent", spent.display()), fig("Left", left)];
        }
        "project_entry" => {
            c.summary = first_line(g("body"));
            c.date = g("entry_date").map(str::to_string);
        }
        "task" => {
            let project = parent_title("project", "project_id")?;
            let done = rec.fields.get("is_completed").and_then(serde_json::Value::as_bool).unwrap_or(false);
            let state = if done {
                "done".to_string()
            } else {
                g("due_date").map(|d| format!("due {d}")).unwrap_or_else(|| "open".into())
            };
            c.summary = join(&[Some(&state), project.as_deref()]);
            c.date = g("due_date").map(str::to_string);
        }
        "material" => {
            let bought = rec.fields.get("is_purchased").and_then(serde_json::Value::as_bool).unwrap_or(false);
            let amount = money(g("actual_amount").or(g("total_amount")).or(g("estimated_amount")), g("currency"));
            c.summary = join(&[g("category"), amount.as_deref(), Some(if bought { "bought" } else { "planned" })]);
            c.date = g("purchased_date").map(str::to_string);
        }
        "research_note" => {
            c.summary = first_line(g("body"));
            c.date = Some(rec.created_utc[..10].to_string());
        }
        "utility_reading" => {
            let provider = parent_title("company", "company_id")?;
            let period = match (g("period_start"), g("period_end")) {
                (Some(a), Some(b)) => Some(format!("{a} – {b}")),
                _ => g("period_end").map(str::to_string),
            };
            let estimated = rec.fields.get("is_estimated").and_then(serde_json::Value::as_bool).unwrap_or(false);
            c.summary = join(&[provider.as_deref(), period.as_deref(), estimated.then_some("estimated")]);
            c.date = g("period_end").map(str::to_string);
            let unit = g("unit").unwrap_or("");
            let usage = rec.fields.get("usage_amount").and_then(serde_json::Value::as_f64).unwrap_or(0.0);
            let days = match (g("period_start").and_then(crate::rules::parse_date), g("period_end").and_then(crate::rules::parse_date)) {
                (Some(a), Some(b)) => (b - a).whole_days().max(1),
                _ => 1,
            };
            let daily = (usage / days as f64 * 100.0).round() / 100.0;
            c.figures = vec![
                fig("Usage", format!("{} {unit}", trim_float(usage))),
                fig("Daily avg", format!("{} {unit}/day", trim_float(daily))),
                fig("Bill", dash(money(g("bill_amount"), g("currency")))),
            ];
        }
        _ => {}
    }
    c.title = cut(&c.title);
    c.summary = c.summary.map(|x| cut(&x));
    Ok(c)
}

/// The visible subject of a schedule, if it has one.
pub fn subject_title(tx: &Transaction<'_>, st: &State, caller: &Caller, rec: &Record) -> rusqlite::Result<Option<String>> {
    Ok(subject_of(tx, st, caller, rec)?.map(|(_, r)| title_of(&r)))
}

/// `(type, record)` of a schedule's subject, when the caller can see it.
pub fn subject_of(tx: &Transaction<'_>, st: &State, caller: &Caller, rec: &Record) -> rusqlite::Result<Option<(&'static str, Record)>> {
    for (col, t) in [("item_id", "item"), ("vehicle_id", "vehicle"), ("feature_id", "feature"), ("pet_id", "pet")] {
        if let Some(id) = rec.str(col) {
            return Ok(visible_record(tx, st, caller, t, id)?.map(|r| (t, r)));
        }
    }
    Ok(None)
}

/// The first visible record a warranty covers.
fn first_covered(tx: &Transaction<'_>, st: &State, caller: &Caller, rec: &Record) -> rusqlite::Result<Option<String>> {
    Ok(covered(tx, st, caller, rec)?.into_iter().next().map(|(_, t)| t))
}

/// `(ref, title)` of each visible record a warranty covers.
pub fn covered(tx: &Transaction<'_>, st: &State, caller: &Caller, rec: &Record) -> rusqlite::Result<Vec<(String, String)>> {
    let mut stmt = tx.prepare("SELECT to_ref FROM record_links WHERE from_type = 'warranty' AND from_id = ?1 AND relation = 'covers' ORDER BY created_utc, id")?;
    let refs: Vec<String> = stmt.query_map([&rec.id], |r| r.get(0))?.collect::<Result<_, _>>()?;
    let mut out = vec![];
    for r in refs {
        if let Some((app, t, id)) = homebrew_server::records::parse_ref(&r) {
            if app == st.app.name {
                if let Some(target) = visible_record(tx, st, caller, t, id)? {
                    out.push((r.clone(), title_of(&target)));
                }
            }
        }
    }
    Ok(out)
}
