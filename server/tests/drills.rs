//! [B17] A backup restores and [B18] kill -9 never corrupts, run against the real `cypherlog`
//! binary with mixed CypherLog writes. Slow: `cargo test --release --features drills --test drills`.
#![allow(non_snake_case)]

#[cfg(feature = "drills")]
mod common;

#[cfg(feature = "drills")]
mod process {
    pub use crate::common::*;
    pub use homebrew_server::testkit::TempDir;
    pub use std::collections::{BTreeMap, BTreeSet};
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    pub const BIN: &str = env!("CARGO_BIN_EXE_cypherlog");

    pub fn cli(args: &[&str], stdin: Option<&str>) -> (bool, String) {
        let mut c = Command::new(BIN);
        c.args(args).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).env_remove("CYPHERLOG_DATA");
        let mut child = c.spawn().expect("run cypherlog");
        if let Some(s) = stdin {
            use std::io::Write;
            child.stdin.take().unwrap().write_all(s.as_bytes()).unwrap();
        }
        drop(child.stdin.take());
        let out = child.wait_with_output().unwrap();
        (out.status.success(), format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr)))
    }

    pub struct Http {
        pub port: u16,
    }

    impl Http {
        pub async fn req(&self, method: &str, path: &str, bearer: Option<&str>, body: Option<&Value>) -> Result<(u16, Value), String> {
            let b = body.map(|b| b.to_string()).unwrap_or_default();
            self.send(method, path, bearer, body.map(|_| ("application/json", b.as_bytes()))).await
        }

        pub async fn upload(&self, path: &str, bearer: &str, bytes: &[u8]) -> Result<(u16, Value), String> {
            self.send("POST", path, Some(bearer), Some(("application/octet-stream", bytes))).await
        }

        async fn send(&self, method: &str, path: &str, bearer: Option<&str>, body: Option<(&str, &[u8])>) -> Result<(u16, Value), String> {
            let mut s = tokio::time::timeout(Duration::from_secs(5), tokio::net::TcpStream::connect(("127.0.0.1", self.port))).await.map_err(|_| "timeout")?.map_err(|e| e.to_string())?;
            let len = body.map(|b| b.1.len()).unwrap_or(0);
            let mut head = format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\nContent-Length: {len}\r\n", self.port);
            if let Some((ct, _)) = body {
                head.push_str(&format!("Content-Type: {ct}\r\nOrigin: http://127.0.0.1:{}\r\n", self.port));
            }
            if let Some(t) = bearer {
                head.push_str(&format!("Authorization: Bearer {t}\r\n"));
            }
            head.push_str("\r\n");
            s.write_all(head.as_bytes()).await.map_err(|e| e.to_string())?;
            if let Some((_, b)) = body {
                s.write_all(b).await.map_err(|e| e.to_string())?;
            }
            let mut out = vec![];
            tokio::time::timeout(Duration::from_secs(10), s.read_to_end(&mut out)).await.map_err(|_| "timeout")?.map_err(|e| e.to_string())?;
            let text = String::from_utf8_lossy(&out).to_string();
            let code: u16 = text.split_whitespace().nth(1).and_then(|c| c.parse().ok()).ok_or("no status")?;
            let (headers, body) = text.split_once("\r\n\r\n").unwrap_or((&text, ""));
            let body = if headers.to_ascii_lowercase().contains("transfer-encoding: chunked") { dechunk(body) } else { body.to_string() };
            Ok((code, serde_json::from_str(&body).unwrap_or(Value::Null)))
        }
    }

    fn dechunk(s: &str) -> String {
        let mut out = String::new();
        let mut rest = s;
        while let Some((len, after)) = rest.split_once("\r\n") {
            let n = usize::from_str_radix(len.trim(), 16).unwrap_or(0);
            if n == 0 || after.len() < n {
                break;
            }
            out.push_str(&after[..n]);
            rest = after[n..].trim_start_matches("\r\n");
        }
        out
    }

    /// A running server, killed when dropped (so a failing drill leaves no process behind).
    pub struct Proc(pub std::process::Child);

    impl Drop for Proc {
        fn drop(&mut self) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }

    fn free_port() -> u16 {
        std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port()
    }

    pub async fn serve(data: &str) -> (Proc, Http) {
        for _ in 0..5 {
            let port = free_port();
            let child = Command::new(BIN)
                .args(["serve", "--data", data, "--listen", &format!("127.0.0.1:{port}"), "--public-url", &format!("http://127.0.0.1:{port}")])
                .env("RUST_LOG", "error")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .unwrap();
            let h = Http { port };
            let t0 = Instant::now();
            while t0.elapsed() < Duration::from_secs(20) {
                if let Ok((200, _)) = h.req("GET", "/api/v1/health", None, None).await {
                    return (Proc(child), h);
                }
                tokio::time::sleep(Duration::from_millis(20)).await;
            }
            let mut child = child;
            let _ = child.kill();
            let _ = child.wait();
        }
        panic!("the server never came up");
    }

    /// SIGKILL, and wait for it to be gone.
    pub fn stop(c: Proc) {
        drop(c);
    }

    /// (data dir, an api key with read+draft+write, a session for what only a person may do).
    pub async fn bootstrapped() -> (TempDir, String, String) {
        let tmp = TempDir::new("drill");
        let d = tmp.path().to_str().unwrap().to_string();
        let (ok, out) = cli(&["bootstrap", "--data", &d, "--username", "olive", "--password-stdin", "--household", "home"], Some("a long password\n"));
        assert!(ok, "{out}");
        let (child, h) = serve(&d).await;
        let (code, v) = h.req("POST", "/api/v1/auth/login", None, Some(&json!({"username": "olive", "password": "a long password", "bearer": true}))).await.unwrap();
        assert_eq!(code, 200, "{v}");
        let sess = v["token"].as_str().unwrap().to_string();
        let (code, v) = h.req("POST", "/api/v1/auth/tokens", Some(&sess), Some(&json!({"kind": "api", "label": "drill", "scopes": ["read", "draft", "write"], "allowed_visibilities": ["private", "household"]}))).await.unwrap();
        assert_eq!(code, 201, "{v}");
        let tok = v["token"].as_str().unwrap().to_string();
        stop(child);
        (tmp, tok, sess)
    }

    /// Every live record of one type, by id.
    pub async fn all(h: &Http, tok: &str, plural: &str) -> BTreeMap<String, Value> {
        let mut out = BTreeMap::new();
        let mut cursor: Option<String> = None;
        let key = plural.replace('-', "_");
        loop {
            let mut p = format!("/api/v1/households/home/{plural}?limit=200&include_archived=true");
            if let Some(c) = &cursor {
                p.push_str(&format!("&cursor={c}"));
            }
            let (code, v) = h.req("GET", &p, Some(tok), None).await.unwrap();
            assert_eq!(code, 200, "{plural}: {v}");
            for n in v[&key].as_array().unwrap_or_else(|| panic!("{plural}: {v}")) {
                out.insert(n["id"].as_str().unwrap().to_string(), n.clone());
            }
            match v["next_cursor"].as_str() {
                Some(c) => cursor = Some(c.to_string()),
                None => return out,
            }
        }
    }

    /// Every type's listing.
    pub async fn everything(h: &Http, tok: &str) -> BTreeMap<String, BTreeMap<String, Value>> {
        let mut out = BTreeMap::new();
        for (_, pl) in TYPES {
            out.insert(pl.to_string(), all(h, tok, pl).await);
        }
        out
    }

    pub fn check(d: &str) {
        let (ok, out) = cli(&["check", "--data", d], None);
        assert!(ok, "check failed: {out}");
    }

    pub async fn post(h: &Http, tok: &str, plural: &str, body: Value) -> Result<(u16, Value), String> {
        h.req("POST", &format!("/api/v1/households/home/{plural}"), Some(tok), Some(&body)).await
    }
}

#[cfg(feature = "drills")]
#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn TestDrillRestore() {
    use process::*;
    let (tmp, tok, sess) = bootstrapped().await;
    let d = tmp.path().to_str().unwrap().to_string();
    let (child, h) = serve(&d).await;
    // N households' worth of every type, with edits, links, files and deletions.
    const N: usize = 12;
    let mut made = 0;
    for i in 0..N {
        let mut ids: std::collections::HashMap<&'static str, String> = Default::default();
        for (t, pl) in TYPES {
            let mut body = body_for(t, &ids, i);
            if !["room", "feature", "work_log", "completion", "vet_visit", "project_entry", "task", "material", "research_note"].contains(t) {
                body["visibility"] = json!(if i % 3 == 0 { "private" } else { "household" });
            }
            let (code, v) = post(&h, &tok, pl, body).await.unwrap();
            assert_eq!(code, 201, "{t}: {v}");
            ids.insert(t, v["id"].as_str().unwrap().to_string());
            made += 1;
        }
        let (code, f) = h.upload("/api/v1/households/home/files", &tok, format!("receipt {i}").as_bytes()).await.unwrap();
        assert!(code == 201, "{f}");
        let (code, v) = h.req("PATCH", &format!("/api/v1/households/home/items/{}", ids["item"]), Some(&tok), Some(&json!({"expected_version": 1, "files": [{"role": "receipt", "sha256": f["sha256"]}]}))).await.unwrap();
        assert_eq!(code, 200, "{v}");
        let (code, v) = h.req("POST", &format!("/api/v1/households/home/warranties/{}/links", ids["warranty"]), Some(&tok), Some(&json!({"ref": format!("cypherlog:item:{}", ids["item"]), "relation": "covers"}))).await.unwrap();
        assert_eq!(code, 201, "{v}");
        if i % 4 == 1 {
            assert_eq!(h.req("DELETE", &format!("/api/v1/households/home/tasks/{}", ids["task"]), Some(&tok), None).await.unwrap().0, 204);
        }
    }
    let before = everything(&h, &tok).await;
    let (code, page) = h.req("GET", "/api/v1/households/home/changes?limit=500", Some(&tok), None).await.unwrap();
    assert_eq!(code, 200);
    let old_cursor = page["next_cursor"].as_str().unwrap().to_string();
    stop(child);
    let (ok, out) = cli(&["backup", "--data", &d], None);
    assert!(ok, "{out}");
    let backup = out.lines().find(|l| l.ends_with(".db")).expect("backup path").trim().to_string();
    // More writes after the backup: creates, a cascade, a hard delete.
    let (child, h) = serve(&d).await;
    for i in 0..20 {
        let (code, _) = post(&h, &tok, "pets", json!({"name": format!("after-{i}"), "pet_type": "Cat"})).await.unwrap();
        assert_eq!(code, 201);
    }
    let some_project = before["projects"].keys().next().unwrap().clone();
    assert_eq!(h.req("DELETE", &format!("/api/v1/households/home/projects/{some_project}?hard=true"), Some(&sess), None).await.unwrap().0, 204);
    stop(child);
    let (ok, out) = cli(&["restore", "--data", &d, "--from", &backup], None);
    assert!(ok, "{out}");
    check(&d);
    let (child, h) = serve(&d).await;
    let after = everything(&h, &tok).await;
    for (pl, recs) in &before {
        assert_eq!(after[pl], *recs, "[B17] the restored {pl} differ from the backed-up ones");
    }
    let (code, v) = h.req("GET", &format!("/api/v1/households/home/changes?cursor={old_cursor}"), Some(&tok), None).await.unwrap();
    assert_eq!((code, v), (410, json!({"error": "resync"})), "[B17] an old cursor continued after a restore");
    // A fresh sync matches the listing.
    let mut synced: BTreeSet<String> = BTreeSet::new();
    let mut cursor: Option<String> = None;
    loop {
        let p = match &cursor { Some(c) => format!("/api/v1/households/home/changes?limit=500&cursor={c}"), None => "/api/v1/households/home/changes?limit=500".into() };
        let (code, page) = h.req("GET", &p, Some(&tok), None).await.unwrap();
        assert_eq!(code, 200);
        for c in page["changed"].as_array().unwrap() {
            if c["deleted"] == false {
                synced.insert(c["ref"].as_str().unwrap().to_string());
            }
        }
        cursor = page["next_cursor"].as_str().map(str::to_string);
        if !page["more"].as_bool().unwrap_or(false) {
            break;
        }
    }
    let listed: BTreeSet<String> = after.iter().flat_map(|(_, recs)| recs.values().map(|r| r["ref"].as_str().unwrap().to_string())).collect();
    assert_eq!(synced, listed, "[B17] a fresh sync differs from the listing");
    stop(child);
    assert!(made >= 17 * 10, "[B19] only {made} records before the backup");
}

#[cfg(feature = "drills")]
#[tokio::test(flavor = "multi_thread", worker_threads = 8)]
async fn TestDrillKillLoop() {
    use process::*;
    use std::sync::{Arc, Mutex};
    const KILLS: usize = 200;
    let (tmp, tok, sess) = bootstrapped().await;
    let d = tmp.path().to_str().unwrap().to_string();
    // What each worker tried and what the server acknowledged, by import ID.
    #[derive(Default)]
    struct Book {
        attempted: BTreeSet<String>,
        acked: BTreeSet<String>,
        /// Hard deletes acknowledged: import IDs that must stay gone, children included.
        gone: BTreeSet<String>,
        /// Hard deletes sent but maybe cut off by the kill: either outcome is right.
        maybe_gone: BTreeSet<String>,
        /// (warranty id, ref) links acknowledged.
        links: BTreeSet<(String, String)>,
        /// (pet id, sha256) files acknowledged.
        files: BTreeSet<(String, String)>,
        ops: std::collections::BTreeMap<&'static str, usize>,
    }
    let book: Arc<Mutex<Book>> = Arc::default();
    // A few fixed targets for links and files.
    let (child, h) = serve(&d).await;
    let (_, item) = post(&h, &tok, "items", json!({"name": "Fridge", "visibility": "household"})).await.unwrap();
    let item = item["id"].as_str().unwrap().to_string();
    stop(child);
    let mut kills = 0;
    for round in 0..KILLS {
        let (child, h) = serve(&d).await;
        // After every restart: every acknowledged write is there, nothing nobody wrote appeared,
        // hard deletes stayed gone with their children, links and files are where they were put.
        {
            let all_now = everything(&h, &tok).await;
            let present: BTreeSet<String> = all_now.values().flat_map(|m| m.values().filter_map(|r| r["external_id"].as_str().map(str::to_string))).collect();
            let b = book.lock().unwrap();
            for e in &b.acked {
                if !b.gone.contains(e) && !b.maybe_gone.contains(e) {
                    assert!(present.contains(e), "[B18] round {round}: acknowledged {e} was lost");
                }
            }
            for e in &present {
                assert!(b.attempted.contains(e), "[B18] round {round}: a record nobody wrote appeared: {e}");
            }
            for e in &b.gone {
                assert!(!present.contains(e) && !present.iter().any(|p| p.starts_with(&format!("{e}/"))), "[B18] round {round}: hard-deleted {e} (or a child) came back");
            }
            for (wid, r) in &b.links {
                let w = all_now["warranties"].get(wid).unwrap_or_else(|| panic!("[B18] warranty {wid} lost"));
                assert!(w["links"].as_array().unwrap().iter().any(|l| l["ref"] == json!(r)), "[B18] round {round}: an acknowledged link was lost");
            }
            for (pid, sha) in &b.files {
                let p = all_now["pets"].get(pid).unwrap_or_else(|| panic!("[B18] pet {pid} lost"));
                assert!(p["files"].as_array().unwrap().iter().any(|f| f["sha256"] == json!(sha)), "[B18] round {round}: an acknowledged file was lost");
            }
        }
        let h = Arc::new(h);
        let mut set = tokio::task::JoinSet::new();
        for worker in 0..6 {
            let (h, tok, sess, book, item) = (h.clone(), tok.clone(), sess.clone(), book.clone(), item.clone());
            set.spawn(async move {
                for k in 0.. {
                    let ext = format!("client:r{round}-w{worker}-{k}");
                    let child_ext = |n: usize| format!("{ext}/{n}");
                    book.lock().unwrap().attempted.insert(ext.clone());
                    let res: Result<(), String> = async {
                        match worker {
                            // A project and its tasks and materials (children inherit).
                            0 => {
                                let (c, v) = post(&h, &tok, "projects", json!({"name": "P", "external_id": ext, "visibility": "household", "budget_amount": "100", "currency": "USD"})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                let pid = v["id"].as_str().unwrap().to_string();
                                for n in 0..2 {
                                    book.lock().unwrap().attempted.insert(child_ext(n));
                                    let (c, v) = post(&h, &tok, "tasks", json!({"project_id": pid, "description": "t", "external_id": child_ext(n)})).await?;
                                    assert_eq!(c, 201, "{v}");
                                    book.lock().unwrap().acked.insert(child_ext(n));
                                }
                                *book.lock().unwrap().ops.entry("project+tasks").or_default() += 1;
                            }
                            // A schedule and a completion (recomputes the due date).
                            1 => {
                                let (c, v) = post(&h, &tok, "maintenance", json!({"description": "m", "item_id": item, "frequency_value": 3, "frequency_unit": "months", "external_id": ext, "visibility": "household"})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                book.lock().unwrap().attempted.insert(child_ext(0));
                                let (c, v) = post(&h, &tok, "completions", json!({"maintenance_id": v["id"], "completed_date": "2026-01-15", "external_id": child_ext(0)})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(child_ext(0));
                                *book.lock().unwrap().ops.entry("schedule+completion").or_default() += 1;
                            }
                            // A warranty linked to the item.
                            2 => {
                                let (c, v) = post(&h, &tok, "warranties", json!({"name": "w", "warranty_type": "Extended", "end_date": "2030-01-01", "external_id": ext, "visibility": "household"})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                let wid = v["id"].as_str().unwrap().to_string();
                                let r = format!("cypherlog:item:{item}");
                                let (c, v) = h.req("POST", &format!("/api/v1/households/home/warranties/{wid}/links"), Some(&tok), Some(&json!({"ref": r, "relation": "covers"}))).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().links.insert((wid, r));
                                *book.lock().unwrap().ops.entry("link").or_default() += 1;
                            }
                            // A pet with an uploaded photo.
                            3 => {
                                let (c, f) = h.upload("/api/v1/households/home/files", &tok, format!("photo {ext}").as_bytes()).await?;
                                assert!(c == 201 || c == 200, "{f}");
                                let sha = f["sha256"].as_str().unwrap().to_string();
                                let (c, v) = post(&h, &tok, "pets", json!({"name": "p", "pet_type": "Dog", "external_id": ext, "visibility": "household", "files": [{"role": "photo", "sha256": sha}]})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                book.lock().unwrap().files.insert((v["id"].as_str().unwrap().to_string(), sha));
                                *book.lock().unwrap().ops.entry("file").or_default() += 1;
                            }
                            // A company with work logs, then hard-deleted (cascade).
                            4 => {
                                let (c, v) = post(&h, &tok, "companies", json!({"name": "c", "service_type": "Plumber", "external_id": ext, "visibility": "household"})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                let cid = v["id"].as_str().unwrap().to_string();
                                book.lock().unwrap().attempted.insert(child_ext(0));
                                let (c, v) = post(&h, &tok, "work-logs", json!({"company_id": cid, "description": "w", "date_start": "2025-01-01", "external_id": child_ext(0)})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(child_ext(0));
                                book.lock().unwrap().maybe_gone.extend([ext.clone(), child_ext(0)]);
                                let (c, _) = h.req("DELETE", &format!("/api/v1/households/home/companies/{cid}?hard=true"), Some(&sess), None).await?;
                                assert_eq!(c, 204);
                                book.lock().unwrap().gone.insert(ext.clone());
                                book.lock().unwrap().gone.insert(child_ext(0));
                                *book.lock().unwrap().ops.entry("hard delete cascade").or_default() += 1;
                            }
                            // A property with a room, then narrowed (children follow).
                            _ => {
                                let (c, v) = post(&h, &tok, "properties", json!({"name": "h", "external_id": ext, "visibility": "household"})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(ext.clone());
                                let pid = v["id"].as_str().unwrap().to_string();
                                book.lock().unwrap().attempted.insert(child_ext(0));
                                let (c, v) = post(&h, &tok, "rooms", json!({"property_id": pid, "name": format!("room {ext}"), "external_id": child_ext(0)})).await?;
                                assert_eq!(c, 201, "{v}");
                                book.lock().unwrap().acked.insert(child_ext(0));
                                let (c, v) = h.req("PATCH", &format!("/api/v1/households/home/properties/{pid}"), Some(&tok), Some(&json!({"expected_version": 1, "visibility": "private"}))).await?;
                                assert_eq!(c, 200, "{v}");
                                *book.lock().unwrap().ops.entry("narrow cascade").or_default() += 1;
                            }
                        }
                        Ok(())
                    }
                    .await;
                    if res.is_err() {
                        return;
                    }
                }
            });
        }
        let wait = 40 + (round * 37 % 160) as u64;
        tokio::time::sleep(std::time::Duration::from_millis(wait)).await;
        stop(child);
        kills += 1;
        while let Some(r) = set.join_next().await {
            r.expect("a worker saw a wrong answer");
        }
        if round % 10 == 0 || round == KILLS - 1 {
            check(&d);
        }
    }
    check(&d);
    let b = book.lock().unwrap();
    assert!(kills >= 200, "[B19] only {kills} kills");
    assert!(b.acked.len() >= KILLS * 5, "[B19] only {} acknowledged writes over {kills} kills", b.acked.len());
    for (op, n) in &b.ops {
        assert!(*n >= 50, "[B19] only {n} {op} operations");
    }
    assert_eq!(b.ops.len(), 6, "[B19] not every kind of write ran: {:?}", b.ops);
}
