//! [B6] Tokens can't become people, [B7] every route is classified, [B11] cookie writes need
//! Origin and JSON, [B14] the server never fetches a URL stored in a record.
#![allow(non_snake_case)]

mod common;
use common::*;
use homebrew_server::routes::Access;
use homebrew_server::testkit::{fill, route_class_sweep, ORIGIN};

/// The routes anyone may call (the crate's). Any other public route is a mistake.
const PUBLIC: &[&str] = &[
    "POST /api/v1/auth/nostr/challenge",
    "POST /api/v1/auth/nostr/verify",
    "POST /api/v1/auth/login",
    "POST /api/v1/auth/logout",
    "POST /api/v1/auth/password-reset",
    "POST /api/v1/auth/password-reset/confirm",
    "POST /api/v1/auth/email-verify/confirm",
    "POST /api/v1/auth/device/authorize",
    "POST /api/v1/auth/device/token",
    "POST /api/v1/invitations/accept",
    "GET /api/v1/health",
    "GET /api/v1/meta",
    "GET /api/v1/openapi.json",
];

/// CypherLog's own routes beyond the per-type ones (SCHEMA §3.2), with the scope each needs.
const OWN: &[(&str, &str)] = &[
    ("GET /api/v1/households/{slug}/maintenance/due", "read"),
    ("GET /api/v1/households/{slug}/warranties/expiring", "read"),
    ("GET /api/v1/households/{slug}/projects/{id}/summary", "read"),
    ("GET /api/v1/households/{slug}/history", "read"),
];

#[tokio::test]
async fn TestInvRouteTableCoversEveryRoute() {
    let w = world();
    let ts = &w.ts;
    let mut seen = std::collections::HashSet::new();
    for e in &ts.routes {
        let key = format!("{} {}", e.method, e.path);
        assert!(seen.insert(key.clone()), "[B7] {key} is registered twice");
        if matches!(e.access, Access::Public | Access::PublicCookieWrite) {
            assert!(PUBLIC.contains(&key.as_str()), "[B7] {key} is public but not on the public list");
        }
    }
    // Every route each type implies, with its class.
    let class = |key: &str| ts.routes.iter().find(|e| format!("{} {}", e.method, e.path) == key).map(|e| e.access);
    for (t, pl) in TYPES {
        for (m, p, want) in [
            ("GET", "", Access::Token(homebrew_server::routes::Scope::Read)),
            ("POST", "", Access::Token(homebrew_server::routes::Scope::Write)),
            ("GET", "/{id}", Access::Token(homebrew_server::routes::Scope::Read)),
            ("PATCH", "/{id}", Access::Token(homebrew_server::routes::Scope::Write)),
            ("DELETE", "/{id}", Access::Token(homebrew_server::routes::Scope::Write)),
            ("POST", "/{id}/restore", Access::Token(homebrew_server::routes::Scope::Write)),
            ("POST", "/{id}/links", Access::Token(homebrew_server::routes::Scope::Write)),
            ("DELETE", "/{id}/links", Access::Token(homebrew_server::routes::Scope::Write)),
            ("GET", "/{id}/files/{file_id}", Access::Token(homebrew_server::routes::Scope::Read)),
        ] {
            let key = format!("{m} /api/v1/households/{{slug}}/{pl}{p}");
            assert_eq!(class(&key), Some(want), "[B7] {t}: {key} is missing or misclassified");
        }
    }
    for (key, _) in OWN {
        assert_eq!(class(key), Some(Access::Token(homebrew_server::routes::Scope::Read)), "[B7] {key}");
    }
    // Links with FiatLife (C10): names for its key only, payments for people only.
    assert_eq!(class("GET /api/v1/link-targets"), Some(Access::Token(homebrew_server::routes::Scope::Peer)), "[B7]");
    for key in ["GET /api/v1/households/{slug}/payments", "POST /api/v1/households/{slug}/payments/receipts", "GET /api/v1/households/{slug}/payments/receipts/{id}", "DELETE /api/v1/households/{slug}/payments/receipts/{id}"] {
        assert_eq!(class(key), Some(Access::Session), "[B7] {key}");
    }
    // A request outside the table answers 404 or 405, never an unclassified handler.
    for (m, p) in [("GET", "/api/v1/nosuch"), ("POST", "/api/v1/households/home/nosuch"), ("DELETE", "/api/v1/households/home/pets"), ("PUT", "/api/v1/households/home/pets/x"), ("POST", "/api/v1/households/home/maintenance/due")] {
        let r = ts.send(m, p, b(&w.owner), None).await;
        assert!(r.code() == 404 || r.code() == 405, "[B7] {m} {p} answered {}", r.code());
    }
    // No credential, the wrong kind or a missing scope is refused before any handler, on every route.
    let n = route_class_sweep(ts, "home", &w.member, &w.admin).await;
    assert!(n >= 400, "[B19] the route-class sweep made only {n} checks");
    assert!(ts.routes.len() >= 17 * 9 + 60, "[B19] only {} routes", ts.routes.len());
}

#[tokio::test]
async fn TestInvTokensCantBecomePeople() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    let (_, api) = ts.mint(&w.owner, "api", &["read", "draft", "write"], &["*"], &["private", "household"]);
    let (_, mcp_tok) = ts.mint(&w.owner, "mcp", &["read", "draft"], &["*"], &["private", "household"]);
    let (_, peer) = ts.mint(&w.owner, "peer_app", &["read"], &["*"], &["private", "household"]);
    let mut n = 0;
    // No token reaches a session or admin route (accounts, tokens, invitations, members, admin).
    for e in &ts.routes {
        if !matches!(e.access, Access::Session | Access::Admin) {
            continue;
        }
        let path = fill(&e.path, &[("slug", "home")]);
        let body = (e.method != "GET" && e.method != "DELETE").then(|| json!({}));
        for (who, tok) in [("api", &api), ("mcp", &mcp_tok), ("peer_app", &peer)] {
            let r = ts.send(e.method.as_str(), &path, Cred::Bearer(tok), body.as_ref()).await;
            assert!(r.code() == 401 || r.code() == 403, "[B6] a {who} token reached {} {}: {}", e.method, e.path, r.code());
            n += 1;
        }
    }
    // Agents only draft: an MCP token can't create, edit, delete, restore or link any type.
    let before = ts.sql(|c| {
        TYPES.iter().map(|(t, _)| c.query_row(&format!("SELECT count(*), coalesce(sum(version), 0) FROM {}", cypherlog::app().record(t).unwrap().table), [], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).unwrap()).collect::<Vec<_>>()
    });
    let parents: std::collections::HashMap<&'static str, String> = made.iter().cloned().collect();
    for (t, i) in &made {
        let pl = plural(t);
        let one = format!("/api/v1/households/home/{pl}/{i}");
        for (m, p, body) in [
            ("POST", format!("/api/v1/households/home/{pl}"), Some(body_for(t, &parents, 9))),
            ("PATCH", one.clone(), Some(json!({"expected_version": 1, "notes": "x"}))),
            ("DELETE", one.clone(), None),
            ("DELETE", format!("{one}?hard=true"), None),
            ("POST", format!("{one}/restore"), Some(json!({}))),
            ("POST", format!("{one}/links"), Some(json!({"ref": "fiatlife:budget:1"}))),
        ] {
            for (who, tok) in [("mcp", &mcp_tok), ("peer_app", &peer)] {
                let r = ts.send(m, &p, Cred::Bearer(tok), body.as_ref()).await;
                assert_eq!(r.code(), 403, "[B6] a {who} token {m} {p}: {}", String::from_utf8_lossy(&r.body));
                n += 1;
            }
        }
        // It may draft, and the draft changes nothing until a person approves it.
        let r = ts.post("/api/v1/households/home/drafts", Cred::Bearer(&mcp_tok), &json!({"record_type": t, "content": body_for(t, &parents, 10)})).await;
        assert_eq!(r.code(), 201, "[B6] mcp draft {t}: {}", String::from_utf8_lossy(&r.body));
        let r = ts.post(&format!("/api/v1/households/home/drafts/{}/done", id(&r.json)), Cred::Bearer(&mcp_tok), &json!({})).await;
        assert_eq!(r.code(), 403, "[B6] an mcp token approved its own {t} draft");
        n += 2;
    }
    let after = ts.sql(|c| {
        TYPES.iter().map(|(t, _)| c.query_row(&format!("SELECT count(*), coalesce(sum(version), 0) FROM {}", cypherlog::app().record(t).unwrap().table), [], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).unwrap()).collect::<Vec<_>>()
    });
    assert_eq!(before, after, "[B6] an agent token changed a record");
    // Over MCP, CypherLog's tools only read; the only writing tool is the crate's create_draft.
    let list = ts.post("/mcp", Cred::Bearer(&mcp_tok), &json!({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})).await;
    let tools: Vec<String> = list.json["result"]["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap().to_string()).collect();
    for own in ["list_properties", "list_records", "maintenance_due", "warranties_expiring", "project_summary", "utility_summary", "record_history"] {
        assert!(tools.contains(&own.to_string()), "[B6] MCP is missing {own}");
    }
    for t in &tools {
        assert!(!["create", "update", "edit", "delete", "remove", "approve"].iter().any(|v| t.starts_with(v)) || t == "create_draft", "[B6] MCP offers a writing tool {t}");
    }
    // An api token with write can write: the refusals above are about the kind, not the setup.
    let r = ts.post("/api/v1/households/home/pets", Cred::Bearer(&api), &json!({"name": "Ok", "pet_type": "Cat"})).await;
    assert_eq!(r.code(), 201);
    assert!(n >= 17 * 14 + 50, "[B19] only {n} token checks ran");
}

#[tokio::test]
async fn TestInvCookieWritesNeedOriginAndJSON() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    let parents: std::collections::HashMap<&'static str, String> = made.iter().cloned().collect();
    let ck = format!("{}={}", ts.state.cfg.session_cookie(), w.owner.session);
    let snapshot = || ts.sql(|c| {
        TYPES.iter().map(|(t, _)| c.query_row(&format!("SELECT count(*), coalesce(sum(version), 0) FROM {}", cypherlog::app().record(t).unwrap().table), [], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))).unwrap()).collect::<Vec<_>>()
    });
    let before = snapshot();
    let bad: Vec<(&str, Vec<(&str, String)>)> = vec![
        ("no Origin", vec![("content-type", "application/json".into())]),
        ("a foreign Origin", vec![("content-type", "application/json".into()), ("origin", "https://evil.example".into())]),
        ("Origin null", vec![("content-type", "application/json".into()), ("origin", "null".into())]),
        ("text/plain", vec![("content-type", "text/plain".into()), ("origin", ORIGIN.into())]),
        ("a form", vec![("content-type", "application/x-www-form-urlencoded".into()), ("origin", ORIGIN.into())]),
    ];
    let mut n = 0;
    // Every CypherLog write route.
    let mut routes: Vec<(&str, String, Value)> = vec![];
    for (t, i) in &made {
        let pl = plural(t);
        let one = format!("/api/v1/households/home/{pl}/{i}");
        routes.push(("POST", format!("/api/v1/households/home/{pl}"), body_for(t, &parents, 5)));
        routes.push(("PATCH", one.clone(), json!({"expected_version": 1, "notes": "x"})));
        routes.push(("DELETE", one.clone(), json!({})));
        routes.push(("POST", format!("{one}/restore"), json!({})));
        routes.push(("POST", format!("{one}/links"), json!({"ref": "fiatlife:budget:1"})));
        routes.push(("DELETE", format!("{one}/links?ref=fiatlife:budget:1"), json!({})));
    }
    for (m, p, body) in &routes {
        let bytes = body.to_string();
        for (what, hs) in &bad {
            let mut headers: Vec<(&str, &str)> = vec![("cookie", ck.as_str())];
            headers.extend(hs.iter().map(|(k, v)| (*k, v.as_str())));
            let r = ts.send_with(m, p, &headers, Some(bytes.as_bytes())).await;
            assert_eq!(r.code(), 403, "[B11] a cookie {m} {p} with {what} answered {}", r.code());
            n += 1;
        }
    }
    // The file upload too.
    for (what, origin) in [("no Origin", None), ("a foreign Origin", Some("https://evil.example"))] {
        let mut headers: Vec<(&str, &str)> = vec![("cookie", ck.as_str()), ("content-type", "application/octet-stream")];
        if let Some(o) = origin {
            headers.push(("origin", o));
        }
        let r = ts.send_with("POST", "/api/v1/households/home/files", &headers, Some(b"bytes")).await;
        assert_eq!(r.code(), 403, "[B11] a cookie upload with {what} answered {}", r.code());
        n += 1;
    }
    assert_eq!(ts.count("SELECT count(*) FROM files"), 0, "[B11] a refused upload stored a file");
    assert_eq!(snapshot(), before, "[B11] a refused cookie write changed a record");
    // Done right, a cookie write works.
    let r = ts.send_with("POST", "/api/v1/households/home/pets", &[("cookie", &ck), ("content-type", "application/json"), ("origin", ORIGIN)], Some(json!({"name": "Rex", "pet_type": "Dog"}).to_string().as_bytes())).await;
    assert_eq!(r.code(), 201);
    assert!(n >= 17 * 6 * 5, "[B19] only {n} cookie writes were tried");
}

/// A local HTTP server counting every connection it gets.
async fn counter() -> (u16, std::sync::Arc<std::sync::atomic::AtomicUsize>) {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = l.local_addr().unwrap().port();
    let hits = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let h = hits.clone();
    tokio::spawn(async move {
        while let Ok((mut s, _)) = l.accept().await {
            h.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            use tokio::io::AsyncWriteExt;
            let _ = s.write_all(b"HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nok").await;
        }
    });
    (port, hits)
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvNoFetchOfRecordURLs() {
    let w = world();
    let ts = &w.ts;
    let (port, hits) = counter().await;
    let url = format!("http://127.0.0.1:{port}/manual.pdf");
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    // A URL in every place a record can hold one: file links, url fields, unknown fields, links.
    let mut places = 0;
    for (t, i) in &made {
        let p = format!("/api/v1/households/home/{}/{i}", plural(t));
        let v = ts.get(&p, b(&w.owner)).await.json["version"].clone();
        let mut body = json!({"expected_version": v, "files": [{"role": "manual", "external_url": url, "name": "manual"}], "x_url": url});
        if ["company", "item", "material", "research_note"].contains(t) {
            let app = cypherlog::app();
            for f in ["website", "url", "product_url", "manual_url"] {
                if app.record(t).unwrap().field(f).is_some() {
                    body[f] = json!(url);
                }
            }
        }
        let r = ts.patch(&p, b(&w.owner), &body).await;
        assert_eq!(r.code(), 200, "{t}: {}", String::from_utf8_lossy(&r.body));
        places += 1;
    }
    // Everything that reads records: reads, cards, search, history, summaries, feed, files, MCP,
    // the daily scan, the jobs, check and export.
    let (_, mcp_tok) = ts.mint(&w.owner, "mcp", &["read", "draft"], &["*"], &["private", "household"]);
    for (t, i) in &made {
        let p = format!("/api/v1/households/home/{}/{i}", plural(t));
        ts.get(&p, b(&w.member)).await;
        ts.get(&format!("/api/v1/cards/cypherlog:{t}:{i}"), b(&w.member)).await;
        ts.post("/api/v1/cards", b(&w.member), &json!({"refs": [format!("cypherlog:{t}:{i}")]})).await;
        let files = ts.get(&p, b(&w.owner)).await.json["files"].clone();
        let fid = files[0]["id"].as_str().unwrap().to_string();
        let r = ts.get(&format!("{p}/files/{fid}"), b(&w.owner)).await;
        assert_eq!(r.code(), 404, "[B14] an external file link is not served (or fetched)");
        mcp(ts, &mcp_tok, "get", json!({"ref": format!("cypherlog:{t}:{i}")})).await;
    }
    for p in ["/api/v1/households/home/search?q=manual", "/api/v1/households/home/maintenance/due", "/api/v1/households/home/warranties/expiring"] {
        ts.get(p, b(&w.member)).await;
    }
    ts.feed_all(b(&w.member), "home", 500).await;
    homebrew_server::jobs::scheduler_once(&ts.state).await.unwrap();
    ts.run_jobs().await;
    let (_, ok) = homebrew_server::backup::check(&ts.state);
    assert!(ok);
    let out = homebrew_server::testkit::TempDir::new("export");
    homebrew_server::backup::export(&ts.state, &w.owner.username, &out.path().join("x")).await.unwrap();
    tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    assert_eq!(hits.load(std::sync::atomic::Ordering::SeqCst), 0, "[B14] the server fetched a URL stored in a record");
    assert!(places >= 17, "[B19] only {places} records held a URL");
    // The counter does count: a fetch would have shown.
    let _ = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    assert_eq!(hits.load(std::sync::atomic::Ordering::SeqCst), 1);
}

/// [P8] A server answers at every address it is given (`also_urls`): a cookie write from any of
/// their origins is accepted and NIP-98 sign-in works at any of them; anything else stays refused.
#[tokio::test]
async fn TestInvEveryConfiguredAddressIsOwn() {
    let also = ["https://box.local", "https://203.0.113.9:8443"];
    let ts = TestServer::with_config(cypherlog::app(), |c| c.also_urls = also.iter().map(|s| s.to_string()).collect());
    let owner = ts.person("olive", false);
    ts.household("home", &owner);
    let ck = format!("{}={}", ts.state.cfg.session_cookie(), owner.session);
    // Cookie writes: JSON and the binary upload, from each address.
    for origin in [ORIGIN, also[0], also[1]] {
        let r = ts.send_with("POST", "/api/v1/households/home/pets", &[("cookie", &ck), ("content-type", "application/json"), ("origin", origin)], Some(json!({"name": "Rex", "pet_type": "Dog"}).to_string().as_bytes())).await;
        assert_eq!(r.code(), 201, "[P8] a cookie write from {origin} answered {}", r.code());
        let r = ts.send_with("POST", "/api/v1/households/home/files", &[("cookie", &ck), ("content-type", "image/jpeg"), ("origin", origin)], Some(format!("\u{ff}\u{d8}\u{ff}{origin}").as_bytes())).await;
        assert!(r.code() == 201 || r.code() == 200, "[P8] an upload from {origin} answered {}", r.code());
    }
    for origin in ["https://evil.example", "https://box.local.evil.example", "http://box.local"] {
        let r = ts.send_with("POST", "/api/v1/households/home/pets", &[("cookie", &ck), ("content-type", "application/json"), ("origin", origin)], Some(json!({"name": "Rex", "pet_type": "Dog"}).to_string().as_bytes())).await;
        assert_eq!(r.code(), 403, "[P8] a cookie write from {origin} answered {}", r.code());
    }
    // Nostr sign-in with `u` at each address; a foreign one is refused.
    for (base, want) in [(also[0], 200), (also[1], 200), ("https://evil.example", 401)] {
        let c = ts.challenge("sign_in", Cred::None).await;
        let url = format!("{base}/api/v1/auth/nostr/verify");
        let ev = ts.nip98_with(&owner.keys, "POST", &url, None, Some(&c), ts.state.clock.unix());
        let body = json!({"event": serde_json::from_str::<Value>(&nostr::JsonUtil::as_json(&ev)).unwrap(), "bearer": true});
        let r = ts.send_public("POST", "/api/v1/auth/nostr/verify", &body, None).await;
        assert_eq!(r.code(), want, "[P8] sign-in with u at {base} answered {}", r.code());
    }
}
