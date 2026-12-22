//! Receipts on payments (SCHEMA §4.2). The file is kept here and nowhere else; of the payment only
//! FiatLife's id for it is. Who sees a receipt follows the payment: the person who added it always
//! does, and anyone else only while FiatLife shows them that payment with their own key.

use std::collections::HashMap;

use axum::body::Bytes;
use axum::extract::{Path, Query, State as AxState};
use axum::http::{Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use rusqlite::{params, OptionalExtension, Transaction};
use serde_json::{json, Value};

use homebrew_server::accounts::{household_tx, role_in, Role};
use homebrew_server::auth::Caller;
use homebrew_server::files::{file_meta, respond, uploaded_by};
use homebrew_server::records;
use homebrew_server::routes::{json_body, Access, Ctx, RouteTable};
use homebrew_server::util::new_id;
use homebrew_server::{ApiError, ApiResult, State};

use crate::payments::{ask, ids, paid_for};

type Q = Query<HashMap<String, String>>;

pub fn register(t: &mut RouteTable) {
    t.add(Method::POST, "/households/{slug}/payments/receipts", Access::Session, add);
    t.add(Method::GET, "/households/{slug}/payments/receipts/{id}", Access::Session, serve);
    t.add(Method::DELETE, "/households/{slug}/payments/receipts/{id}", Access::Session, remove);
}

/// Receipts by the payment they are for, and the caller's own whose payment isn't among those.
#[derive(Default)]
pub struct Receipts {
    pub on: HashMap<String, Vec<Value>>,
    pub others: Vec<Value>,
}

/// The receipts a page shows beside `payments`, the ones FiatLife just showed the caller.
pub fn list(tx: &Transaction<'_>, st: &State, caller: &Caller, household: &str, record: &str, payments: &[String]) -> ApiResult<Receipts> {
    let mut q = tx.prepare(
        "SELECT p.id, p.payment_id, p.record_type, p.record_id, p.name, p.created_by, f.detected_type, f.bytes
         FROM payment_receipts p JOIN files f ON f.sha256 = p.sha256
         WHERE p.household_id = ?1 AND (p.payment_id IN (SELECT value FROM json_each(?2)) OR (p.record_id = ?3 AND p.created_by = ?4))
         ORDER BY p.created_utc, p.id",
    )?;
    let rows: Vec<(String, String, String, String, Option<String>, String, String, i64)> = q
        .query_map(params![household, json!(payments).to_string(), record, caller.user_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?))
        })?
        .collect::<Result<_, _>>()?;
    let owns = role_in(tx, caller, household)? == Some(Role::Owner);
    let mut out = Receipts::default();
    for (id, payment, rtype, rid, name, by, mime, bytes) in rows {
        let mine = by == caller.user_id;
        if !mine && !sees_record(tx, st, caller, &rtype, &rid)? {
            continue;
        }
        let v = json!({"id": id, "name": name, "mime": mime, "bytes": bytes, "can_remove": mine || owns});
        if payments.contains(&payment) {
            out.on.entry(payment).or_default().push(v);
        } else {
            out.others.push(v);
        }
    }
    Ok(out)
}

/// A receipt kept on a private business stays private, even when its payment is also for something
/// shared. One in the trash hides nothing.
fn sees_record(tx: &Transaction<'_>, st: &State, caller: &Caller, rtype: &str, id: &str) -> ApiResult<bool> {
    let rt = st.app.record(rtype).ok_or(ApiError::NotFound)?;
    Ok(match records::load(tx, rt, id)? {
        Some(r) => records::can_see_ignoring_delete(tx, caller, &r)?,
        None => false,
    })
}

/// `{ref, payment_id, sha256, name?}`: keep an uploaded file as a payment's receipt. The payment must
/// be one FiatLife shows the caller for that record now; `409` when FiatLife can't be asked.
async fn add(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path(slug): Path<String>, body: Bytes) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let b: Value = json_body(&body)?;
    let text = |k: &str| b.get(k).and_then(Value::as_str).map(String::from);
    let payment = text("payment_id").ok_or_else(|| ApiError::Validation("payment_id".into()))?;
    let sha = text("sha256").ok_or_else(|| ApiError::Validation("sha256".into()))?;
    let name = text("name").map(|n| n.trim().to_string()).filter(|n| !n.is_empty());
    if name.as_ref().is_some_and(|n| n.chars().count() > 200 || n.chars().any(char::is_control)) {
        return Err(ApiError::Validation("name".into()));
    }
    let (who, st, sl, r) = (caller.clone(), s.clone(), slug.clone(), text("ref"));
    let rec = s
        .db
        .read(move |tx| {
            let rec = paid_for(tx, &st, &who, &sl, r.as_ref())?;
            if !household_tx(tx, &who, &sl)?.role.writes() {
                return Err(ApiError::Forbidden);
            }
            Ok(rec)
        })
        .await?;
    let (seen, _) = ask(&s, &caller.user_id, &rec).await.map_err(|_| ApiError::Conflict)?;
    if !ids(&seen).contains(&payment) {
        return Err(ApiError::NotFound);
    }
    let st = s.clone();
    let (status, id) = s
        .db
        .write(move |tx| -> ApiResult<(StatusCode, String)> {
            // Asked again: FiatLife may have taken seconds to answer.
            let h = household_tx(tx, &caller, &slug)?;
            if !h.role.writes() {
                return Err(ApiError::Forbidden);
            }
            let rt = st.app.record(rec.rtype).ok_or(ApiError::NotFound)?;
            records::visible_in(tx, &caller, &h, rt, &rec.id)?;
            let had: Option<String> = tx
                .query_row(
                    "SELECT id FROM payment_receipts WHERE household_id = ?1 AND payment_id = ?2 AND record_id = ?3 AND created_by = ?4 AND sha256 = ?5",
                    params![h.id, payment, rec.id, caller.user_id, sha],
                    |r| r.get(0),
                )
                .optional()?;
            if let Some(id) = had {
                return Ok((StatusCode::OK, id));
            }
            if !uploaded_by(tx, &sha, &caller.user_id, &h.id)? || file_meta(tx, &sha)?.is_none() {
                return Err(ApiError::Validation("sha256".into()));
            }
            let id = new_id();
            tx.execute(
                "INSERT INTO payment_receipts (id, household_id, payment_id, record_type, record_id, sha256, name, created_utc, created_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![id, h.id, payment, rec.rtype, rec.id, sha, name, st.now(), caller.user_id],
            )?;
            Ok((StatusCode::CREATED, id))
        })
        .await?;
    Ok((status, Json(json!({"id": id}))).into_response())
}

struct Found {
    sha: String,
    name: Option<String>,
    can_remove: bool,
}

/// The receipt, if the caller may see it: theirs, or on a payment FiatLife shows them for `?ref=`.
/// Missing and hidden answer the same `404`.
async fn find(s: &State, caller: &Caller, slug: String, id: String, r: Option<String>) -> ApiResult<Found> {
    let (who, st) = (caller.clone(), s.clone());
    let (found, payment, rec) = s
        .db
        .read(move |tx| -> ApiResult<_> {
            let h = household_tx(tx, &who, &slug)?;
            let row: Option<(String, Option<String>, String, String, String, String)> = tx
                .query_row(
                    "SELECT sha256, name, payment_id, record_type, record_id, created_by FROM payment_receipts WHERE id = ?1 AND household_id = ?2",
                    params![id, h.id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?)),
                )
                .optional()?;
            let (sha, name, payment, rtype, rid, by) = row.ok_or(ApiError::NotFound)?;
            let mine = by == who.user_id;
            let found = Found { sha, name, can_remove: mine || h.role == Role::Owner };
            if mine {
                return Ok((found, payment, None));
            }
            if !sees_record(tx, &st, &who, &rtype, &rid)? {
                return Err(ApiError::NotFound);
            }
            let rec = paid_for(tx, &st, &who, &slug, r.as_ref()).map_err(|_| ApiError::NotFound)?;
            Ok((found, payment, Some(rec)))
        })
        .await?;
    if let Some(rec) = rec {
        let (seen, _) = ask(s, &caller.user_id, &rec).await.map_err(|_| ApiError::NotFound)?;
        if !ids(&seen).contains(&payment) {
            return Err(ApiError::NotFound);
        }
    }
    Ok(found)
}

async fn serve(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path((slug, id)): Path<(String, String)>, Query(q): Q) -> ApiResult<Response> {
    let f = find(&s, ctx.caller()?, slug, id, q.get("ref").cloned()).await?;
    Ok(respond(&s, &f.sha, true, f.name.as_deref()))
}

/// Who added it, or an owner of the household who can see it. The file goes when nothing else uses it.
async fn remove(AxState(s): AxState<State>, Extension(ctx): Extension<Ctx>, Path((slug, id)): Path<(String, String)>, Query(q): Q) -> ApiResult<Response> {
    let f = find(&s, ctx.caller()?, slug, id.clone(), q.get("ref").cloned()).await?;
    if !f.can_remove {
        return Err(ApiError::Forbidden);
    }
    s.db.write(move |tx| -> ApiResult<()> {
        tx.execute("DELETE FROM payment_receipts WHERE id = ?1", [&id])?;
        Ok(())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}
