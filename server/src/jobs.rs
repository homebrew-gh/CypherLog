//! The daily due scan, the scheduler producer and CypherLog's notices (SCHEMA §6, §7).

use rusqlite::{params, OptionalExtension, Transaction};
use serde_json::json;

use homebrew_server::jobs::{commit, handler, JobCtx, JobError, JobHandler};
use homebrew_server::server::SchedulerProducer;
use homebrew_server::State;

use crate::rules;

pub const MAINTENANCE_DUE: &str = "maintenance_due";
pub const WARRANTY_EXPIRING: &str = "warranty_expiring";

/// Fixed texts: no record content ever leaves the server in a notice (SCHEMA §7, C7).
pub const MAINTENANCE_MESSAGE: &str = "Maintenance is due soon in CypherLog. Open CypherLog to see what.";
pub const WARRANTY_MESSAGE: &str = "A warranty is ending soon in CypherLog. Open CypherLog to see which.";

/// Each pass queues today's scan for every household, once (dedupe per household and local date).
pub fn producer() -> SchedulerProducer {
    std::sync::Arc::new(|st: &State, tx: &Transaction<'_>, now| {
        let today = st.today();
        let nows = homebrew_server::clock::fmt_utc(now);
        let mut stmt = tx.prepare("SELECT id FROM households")?;
        let ids: Vec<String> = stmt.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
        for h in ids {
            homebrew_server::jobs::enqueue(tx, &nows, "due_scan", Some(&format!("due_scan:{h}:{today}")), &json!({"household_id": h, "date": today}), None)?;
        }
        Ok(())
    })
}

pub fn due_scan_handler() -> JobHandler {
    handler(|ctx: JobCtx| async move {
        let hid = ctx.payload["household_id"].as_str().ok_or_else(|| JobError::Permanent("household_id".into()))?.to_string();
        let st = ctx.state.clone();
        commit(&ctx, move |tx| scan(tx, &st, &hid).map_err(|e| JobError::Transient(e.to_string())))
            .await
            .map(|_| ())
    })
}

fn shift(d: &str, n: i64) -> String {
    rules::parse_date(d).and_then(|x| x.checked_add(time::Duration::days(n))).map(rules::fmt_date).unwrap_or_else(|| d.to_string())
}

/// Members who can see a record: every member for `household`, the owner (if still a member) for
/// `private`.
fn audience(tx: &Transaction<'_>, household_id: &str, owner: &str, visibility: &str) -> rusqlite::Result<Vec<String>> {
    let mut stmt = tx.prepare("SELECT user_id FROM household_members WHERE household_id = ?1 ORDER BY user_id")?;
    let members: Vec<String> = stmt.query_map([household_id], |r| r.get(0))?.collect::<Result<_, _>>()?;
    Ok(members.into_iter().filter(|m| visibility == "household" || m == owner).collect())
}

/// Queue a notice unless this key was ever queued. Returns whether it was queued.
fn notice(tx: &Transaction<'_>, st: &State, household_id: &str, user: &str, event: &str, key: &str, message: &str) -> rusqlite::Result<bool> {
    let n = tx.execute(
        "INSERT INTO due_notices (key, household_id, created_utc) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO NOTHING",
        params![key, household_id, st.now()],
    )?;
    if n == 0 {
        return Ok(false);
    }
    homebrew_server::notify::emit(tx, st, user, event, key, message)?;
    Ok(true)
}

/// SCHEMA §6: recompute schedules that rolled over, then queue `maintenance_due` and
/// `warranty_expiring` notices. Safe to run any number of times.
pub fn scan(tx: &Transaction<'_>, st: &State, household_id: &str) -> Result<usize, homebrew_server::ApiError> {
    let today = st.today();
    let exists: Option<i64> = tx.query_row("SELECT 1 FROM households WHERE id = ?1", [household_id], |r| r.get(0)).optional()?;
    if exists.is_none() {
        return Ok(0);
    }
    // Rolled over: a date that has passed with no completion moves to the next period.
    let ids: Vec<String> = {
        let mut stmt = tx.prepare(
            "SELECT id FROM maintenance WHERE household_id = ?1 AND deleted_utc IS NULL AND (next_due_date IS NULL OR next_due_date <= ?2)",
        )?;
        let r = stmt.query_map(params![household_id, today], |r| r.get(0))?.collect::<Result<_, _>>()?;
        r
    };
    for id in ids {
        crate::types::recompute_schedule(tx, st, &id, &today)?;
    }
    let mut sent = 0;
    let until = shift(&today, 7);
    let due: Vec<(String, String, String, String)> = {
        let mut stmt = tx.prepare(
            "SELECT id, owner_user_id, visibility, next_due_date FROM maintenance
             WHERE household_id = ?1 AND deleted_utc IS NULL AND is_archived = 0 AND next_due_date IS NOT NULL AND next_due_date <= ?2",
        )?;
        let r = stmt.query_map(params![household_id, until], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?.collect::<Result<_, _>>()?;
        r
    };
    for (id, owner, vis, date) in due {
        for user in audience(tx, household_id, &owner, &vis)? {
            if notice(tx, st, household_id, &user, MAINTENANCE_DUE, &format!("{MAINTENANCE_DUE}:{id}:{date}:{user}"), MAINTENANCE_MESSAGE)? {
                sent += 1;
            }
        }
    }
    let warranties: Vec<(String, String, String, Option<String>, Option<String>)> = {
        let mut stmt = tx.prepare(
            "SELECT id, owner_user_id, visibility, end_date, extended_end_date FROM warranties
             WHERE household_id = ?1 AND deleted_utc IS NULL AND is_archived = 0 AND is_lifetime = 0
               AND (end_date IS NOT NULL OR extended_end_date IS NOT NULL)",
        )?;
        let r = stmt.query_map([household_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?.collect::<Result<_, _>>()?;
        r
    };
    for (id, owner, vis, end, ext) in warranties {
        let end = match (end, ext) {
            (Some(a), Some(b)) => if b > a { b } else { a },
            (a, b) => match a.or(b) {
                Some(x) => x,
                None => continue,
            },
        };
        // Thirty days before (caught up if the server was off that day), and on the day (caught up
        // for a week).
        let threshold = if today >= shift(&end, -30) && today < end {
            Some(30)
        } else if today >= end && today <= shift(&end, 7) {
            Some(0)
        } else {
            None
        };
        let Some(th) = threshold else { continue };
        for user in audience(tx, household_id, &owner, &vis)? {
            if notice(tx, st, household_id, &user, WARRANTY_EXPIRING, &format!("{WARRANTY_EXPIRING}:{id}:{end}:{th}:{user}"), WARRANTY_MESSAGE)? {
                sent += 1;
            }
        }
    }
    Ok(sent)
}
