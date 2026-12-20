//! Files on records (SCHEMA §2.16, §3.3; proposal P3): one `record_files` table for every type.
//! The bytes live in the crate's content-addressed store; a row says which record uses which file.
//! A file row is part of its record: read, written and hidden exactly with it.

use std::collections::HashMap;

use axum::extract::{Path, State as AxState};
use axum::http::Method;
use axum::response::Response;
use axum::Extension;
use rusqlite::{params, OptionalExtension, Transaction};
use serde_json::{json, Map, Value};

use homebrew_server::records::{self, Record, WriteCtx};
use homebrew_server::routes::{Access, Ctx, RouteTable, Scope};
use homebrew_server::{ApiError, ApiResult, State};

pub const ROLES: &[&str] = &["receipt", "manual", "document", "invoice", "photo", "warranty"];
const MAX_FILES: usize = 100;

fn bad(f: &str) -> ApiError {
    ApiError::Validation(f.to_string())
}

struct Wanted {
    role: String,
    sha256: Option<String>,
    external_url: Option<String>,
    name: Option<String>,
    meta: Map<String, Value>,
}

fn parse(list: &Value) -> ApiResult<Vec<Wanted>> {
    let arr = list.as_array().ok_or_else(|| bad("files"))?;
    if arr.len() > MAX_FILES {
        return Err(bad("files"));
    }
    let mut out = vec![];
    for e in arr {
        let o = e.as_object().ok_or_else(|| bad("files"))?;
        let role = o.get("role").and_then(Value::as_str).filter(|r| ROLES.contains(r)).ok_or_else(|| bad("files.role"))?;
        let sha = match o.get("sha256") {
            None | Some(Value::Null) => None,
            Some(Value::String(h)) if h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit()) => Some(h.to_ascii_lowercase()),
            _ => return Err(bad("files.sha256")),
        };
        let url = match o.get("external_url") {
            None | Some(Value::Null) => None,
            Some(Value::String(u)) => {
                let ok = u.len() <= 2000
                    && url::Url::parse(u).is_ok_and(|p| p.scheme() == "https" || p.scheme() == "http")
                    && !u.chars().any(char::is_control);
                if !ok {
                    return Err(bad("files.external_url"));
                }
                Some(u.clone())
            }
            _ => return Err(bad("files.external_url")),
        };
        if sha.is_some() == url.is_some() {
            return Err(bad("files"));
        }
        let name = match o.get("name") {
            None | Some(Value::Null) => None,
            Some(Value::String(n)) if n.chars().count() <= 200 && !n.chars().any(char::is_control) => Some(n.clone()),
            _ => return Err(bad("files.name")),
        };
        let meta = match o.get("meta") {
            None | Some(Value::Null) => Map::new(),
            Some(Value::Object(m)) if Value::Object(m.clone()).to_string().len() <= 4096 => m.clone(),
            _ => return Err(bad("files.meta")),
        };
        out.push(Wanted { role: role.to_string(), sha256: sha, external_url: url, name, meta });
    }
    Ok(out)
}

/// Replace a record's files with `list` (create and edit both send the full list). A stored file
/// must be one the caller uploaded into this household, or one the record already has. Rows that
/// stay keep their id, so links to them don't break.
pub fn replace(tx: &Transaction<'_>, ctx: &WriteCtx<'_>, rtype: &str, rec: &Record, list: &Value) -> ApiResult<()> {
    let wanted = parse(list)?;
    let mut existing: HashMap<(String, String), (String, String)> = HashMap::new();
    {
        let mut st = tx.prepare("SELECT id, role, COALESCE(sha256, external_url), created_utc FROM record_files WHERE record_id = ?1")?;
        let rows = st.query_map([&rec.id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?)))?;
        for row in rows {
            let (id, role, key, created) = row?;
            existing.insert((role, key), (id, created));
        }
    }
    tx.execute("DELETE FROM record_files WHERE record_id = ?1", [&rec.id])?;
    let now = ctx.state.now();
    let by = ctx.caller.provenance();
    let mut seen = std::collections::HashSet::new();
    for (pos, w) in wanted.into_iter().enumerate() {
        let key = w.sha256.clone().or(w.external_url.clone()).expect("one of them");
        if !seen.insert((w.role.clone(), key.clone())) {
            continue;
        }
        let kept = existing.get(&(w.role.clone(), key.clone())).cloned();
        let (mime, bytes) = match &w.sha256 {
            Some(h) => {
                let mine = homebrew_server::files::uploaded_by(tx, h, &ctx.caller.user_id, &ctx.household.id)?;
                let had = existing.keys().any(|(_, k)| k == h);
                if !mine && !had {
                    return Err(bad("files.sha256"));
                }
                let (bytes, mime) = homebrew_server::files::file_meta(tx, h)?.ok_or_else(|| bad("files.sha256"))?;
                (Some(mime), Some(bytes))
            }
            None => (None, None),
        };
        let (id, created) = kept.unwrap_or_else(|| (homebrew_server::util::new_id(), now.clone()));
        tx.execute(
            "INSERT INTO record_files (id, household_id, record_type, record_id, role, sha256, name, mime, bytes, status, external_url, meta_json, position, created_utc, created_by)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
            params![
                id,
                rec.household_id,
                rtype,
                rec.id,
                w.role,
                w.sha256,
                w.name,
                mime,
                bytes,
                if w.sha256.is_some() { "stored" } else { "external" },
                w.external_url,
                Value::Object(w.meta).to_string(),
                pos as i64,
                created,
                by
            ],
        )?;
    }
    Ok(())
}

/// The record's files as the API shows them.
pub fn list_json(tx: &Transaction<'_>, record_id: &str) -> rusqlite::Result<Value> {
    let mut st = tx.prepare(
        "SELECT id, role, sha256, name, mime, bytes, status, external_url, meta_json FROM record_files WHERE record_id = ?1 ORDER BY position, created_utc, id",
    )?;
    let rows = st.query_map([record_id], |r| {
        let meta: String = r.get(8)?;
        Ok(json!({
            "id": r.get::<_, String>(0)?,
            "role": r.get::<_, String>(1)?,
            "sha256": r.get::<_, Option<String>>(2)?,
            "name": r.get::<_, Option<String>>(3)?,
            "mime": r.get::<_, Option<String>>(4)?,
            "bytes": r.get::<_, Option<i64>>(5)?,
            "status": r.get::<_, String>(6)?,
            "external_url": r.get::<_, Option<String>>(7)?,
            "meta": serde_json::from_str::<Value>(&meta).unwrap_or(json!({})),
        }))
    })?;
    Ok(Value::Array(rows.collect::<Result<_, _>>()?))
}

/// `GET /households/{slug}/<plural>/{id}/files/{file id}` for every type: the record's own access
/// check, then B §11's headers. Missing and hidden answer the same `404`.
pub fn register(t: &mut RouteTable) {
    let types: Vec<(&'static str, &'static str)> = t.state().app.records.iter().map(|r| (r.name, r.plural)).collect();
    for (name, plural) in types {
        t.add(
            Method::GET,
            &format!("/households/{{slug}}/{plural}/{{id}}/files/{{file_id}}"),
            Access::Token(Scope::Read),
            move |s, e, p| serve(s, e, p, name),
        );
    }
}

async fn serve(
    AxState(s): AxState<State>,
    Extension(ctx): Extension<Ctx>,
    Path((slug, id, file_id)): Path<(String, String, String)>,
    name: &'static str,
) -> ApiResult<Response> {
    let caller = ctx.caller()?.clone();
    let st = s.clone();
    let found = s
        .db
        .read(move |tx| -> ApiResult<(String, Option<String>)> {
            let rt = st.app.record(name).ok_or(ApiError::NotFound)?;
            let h = homebrew_server::accounts::household_tx(tx, &caller, &slug)?;
            let rec = records::visible_in(tx, &caller, &h, rt, &id)?;
            let row: Option<(Option<String>, Option<String>)> = tx
                .query_row(
                    "SELECT sha256, name FROM record_files WHERE id = ?1 AND record_id = ?2",
                    params![file_id, rec.id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()?;
            match row {
                Some((Some(sha), fname)) => Ok((sha, fname)),
                _ => Err(ApiError::NotFound),
            }
        })
        .await?;
    Ok(homebrew_server::files::respond(&s, &found.0, true, found.1.as_deref()))
}
