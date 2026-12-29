//! [B3] Import IDs never cross owners, and [B4] unknown fields survive, for all 17 types.
#![allow(non_snake_case)]

mod common;
use common::*;
use std::collections::HashMap;

const CHILDREN: &[&str] = &["room", "feature", "work_log", "completion", "vet_visit", "project_entry", "task", "material", "research_note"];

fn normalize(r: &Resp, ext: &str) -> (u16, String) {
    let mut v = r.json.clone();
    if let Some(o) = v.as_object_mut() {
        for k in ["id", "ref", "created_utc", "updated_utc"] {
            if o.contains_key(k) {
                o.insert(k.into(), json!("_"));
            }
        }
        // Room and feature names are made unique per attempt by `create`; the server only echoes them.
        if o.get("name").and_then(Value::as_str).is_some_and(|n| n.starts_with("Room ")) {
            o.insert("name".into(), json!("_"));
        }
        if o.get("external_id").and_then(Value::as_str) == Some(ext) {
            o.insert("external_id".into(), json!("_"));
        }
    }
    (r.code(), v.to_string())
}

fn parents_of(made: &[(&'static str, String)]) -> HashMap<&'static str, String> {
    made.iter().cloned().collect()
}

async fn create(ts: &TestServer, cred: Cred<'_>, slug: &str, t: &str, parents: &HashMap<&'static str, String>, vis: &str, ext: &str) -> Resp {
    // Room and feature names are unique in a property, so each attempt gets its own.
    let mut body = body_for(t, parents, 7);
    if body.get("name").is_some() && ["room", "feature"].contains(&t) {
        static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        body["name"] = json!(format!("Room {}", N.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    }
    if !CHILDREN.contains(&t) {
        body["visibility"] = json!(vis);
    }
    body["external_id"] = json!(ext);
    ts.post(&format!("/api/v1/households/{slug}/{}", plural(t)), cred, &body).await
}

#[tokio::test]
async fn TestInvExternalIDNoCrossOwner() {
    let w = world();
    let ts = &w.ts;
    let priv_parents = parents_of(&make_all(ts, b(&w.owner), "home", "private", 1).await);
    let hh_parents = parents_of(&make_all(ts, b(&w.owner), "home", "household", 2).await);
    let away_parents = parents_of(&make_all(ts, b(&w.stranger), "away", "household", 3).await);
    let (_, hh_tok) = ts.mint(&w.owner, "api", &["read", "draft", "write"], &["*"], &["household"]);
    let mut n = 0;
    let mut fresh = 0;
    for (t, _) in TYPES {
        let priv_ext = format!("client:{t}:private");
        let hh_ext = format!("client:{t}:household");
        let a = create(ts, b(&w.owner), "home", t, &priv_parents, "private", &priv_ext).await;
        assert_eq!(a.code(), 201, "{t}: {}", String::from_utf8_lossy(&a.body));
        let hh = create(ts, b(&w.owner), "home", t, &hh_parents, "household", &hh_ext).await;
        assert_eq!(hh.code(), 201);
        let table = cypherlog::app().record(t).unwrap().table;
        let live = |ext: &str| ts.count(&format!("SELECT count(*) FROM {table} WHERE external_id = '{ext}' AND creator_user_id = '{}' AND deleted_utc IS NULL", w.owner.id));
        // Another person's identical import ID is no match and no oracle.
        for (who, cred, slug, parents) in [("member", b(&w.member), "home", &hh_parents), ("reader", b(&w.reader), "home", &hh_parents), ("stranger", b(&w.stranger), "away", &away_parents)] {
            for ext in [&priv_ext, &hh_ext] {
                fresh += 1;
                let fake = format!("client:fresh:{fresh}");
                let x = create(ts, cred, slug, t, parents, "household", ext).await;
                let y = create(ts, cred, slug, t, parents, "household", &fake).await;
                assert_eq!(normalize(&x, ext), normalize(&y, &fake), "[B3] {who} creating a {t} with the owner's {ext} differs from a fresh import ID");
                assert!(x.json.get("id") != a.json.get("id") && x.json.get("id") != hh.json.get("id") || x.code() >= 400, "[B3] {who} got the owner's {t}");
                n += 1;
            }
        }
        assert_eq!((live(&priv_ext), live(&hh_ext)), (1, 1), "[B3] {t}: the owner's records were touched");
        // The owner's own household-only token: content-free 409 for the private one.
        let r = create(ts, Cred::Bearer(&hh_tok), "home", t, &hh_parents, "household", &priv_ext).await;
        assert_eq!((r.code(), r.json.clone()), (409, json!({"error": "conflict"})), "[B3] {t}: narrower token reusing a private import ID");
        let r = create(ts, Cred::Bearer(&hh_tok), "home", t, &hh_parents, "household", &hh_ext).await;
        assert_eq!((r.code(), r.json["id"].clone()), (200, hh.json["id"].clone()), "[B3] {t}: a visible import ID returns the existing record");
        // The owner's retry returns the existing record unchanged.
        let r = create(ts, b(&w.owner), "home", t, &priv_parents, "private", &priv_ext).await;
        assert_eq!((r.code(), r.json["id"].clone(), r.json["version"].clone()), (200, a.json["id"].clone(), json!(1)), "[B3] {t}: retry");
        n += 3;
    }
    assert!(n >= 17 * 9, "[B19] only {n} import-ID checks ran");
}

#[tokio::test]
async fn TestInvUnknownFieldsSurvive() {
    let w = world();
    let ts = &w.ts;
    let made = make_all(ts, b(&w.owner), "home", "household", 1).await;
    let future = json!({"keep": ["me", 1, {"deep": true}]});
    let url = |t: &str, i: &str| format!("/api/v1/households/home/{}/{i}", plural(t));
    let ver = |t: &str, i: &str| {
        let tbl = cypherlog::app().record(t).unwrap().table;
        ts.count(&format!("SELECT version FROM {tbl} WHERE id = '{i}'"))
    };
    // Plant unknown fields on every record, through the API and straight in the row.
    for (t, i) in &made {
        let r = ts.patch(&url(t, i), b(&w.owner), &json!({"expected_version": ver(t, i), "x_future": future, "x_plain": format!("plain {t}")})).await;
        assert_eq!(r.code(), 200, "{t}: {}", String::from_utf8_lossy(&r.body));
        let tbl = cypherlog::app().record(t).unwrap().table;
        ts.sql(|c| c.execute(&format!("UPDATE {tbl} SET extensions_json = json_set(extensions_json, '$.x_db', json('{{\"from\":\"db\"}}')) WHERE id = ?1"), [i]).unwrap());
    }
    // Every kind of rewrite: edits, links, files, parent narrowing and widening (which rewrite
    // every child), soft delete and restore, draft approval.
    let mut rewrites = 0;
    for (t, i) in &made {
        let mut bodies = vec![json!({"x_other": 1}), json!({"files": [{"role": "manual", "external_url": "https://example.com/m.pdf"}]})];
        if !CHILDREN.contains(t) {
            bodies.push(json!({"links": [{"ref": "fiatlife:budget:1"}]}));
        }
        for body in bodies {
            let mut b2 = body.clone();
            b2["expected_version"] = json!(ver(t, i));
            let r = ts.patch(&url(t, i), b(&w.owner), &b2).await;
            assert_eq!(r.code(), 200, "{t} {body}: {}", String::from_utf8_lossy(&r.body));
            rewrites += 1;
        }
        // An approved edit draft (drafts may change known fields only) keeps the unknown ones.
        let app = cypherlog::app();
        let rt = app.record(t).unwrap();
        let text = ["notes", "description", "body", "reason", "title"].into_iter().find(|k| rt.field(k).is_some()).unwrap_or_else(|| panic!("{t} has no text field"));
        let d = ts.post("/api/v1/households/home/drafts", b(&w.owner), &json!({"record_type": t, "target_id": i, "content": {text: "from a draft"}})).await;
        assert_eq!(d.code(), 201, "{t}: {}", String::from_utf8_lossy(&d.body));
        let r = ts.post(&format!("/api/v1/households/home/drafts/{}/done", id(&d.json)), b(&w.owner), &json!({})).await;
        assert_eq!(r.code(), 200, "{t} approve: {}", String::from_utf8_lossy(&r.body));
        rewrites += 1;
    }
    // Narrowing a parent rewrites its children (C1). A property or company can't be narrowed while
    // household records (`project`/`utility_reading`) point at it (C2), so only unreferenced parents are narrowed.
    for t in ["property", "company", "maintenance", "pet", "project"] {
        let i = of(&made, t);
        for vis in if t == "property" || t == "company" { &[][..] } else { &["private", "household"][..] } {
            let r = ts.patch(&url(t, &i), b(&w.owner), &json!({"expected_version": ver(t, &i), "visibility": vis})).await;
            assert_eq!(r.code(), 200, "{t} -> {vis}: {}", String::from_utf8_lossy(&r.body));
            rewrites += 1;
        }
        assert_eq!(ts.delete(&url(t, &i), b(&w.owner)).await.code(), 204);
        assert_eq!(ts.post(&format!("{}/restore", url(t, &i)), b(&w.owner), &json!({})).await.code(), 200);
        rewrites += 2;
    }
    // Every record kept all three, read back, in the feed and in the export.
    let (items, _, _) = ts.feed_all(b(&w.member), "home", 500).await;
    for (t, i) in &made {
        let g = ts.get(&url(t, i), b(&w.member)).await;
        assert_eq!(g.code(), 200, "{t}");
        assert_eq!(g.json["x_future"], future, "[B4] {t} lost x_future: {}", g.json);
        assert_eq!(g.json["x_db"], json!({"from": "db"}), "[B4] {t} lost x_db");
        assert_eq!(g.json["x_plain"], json!(format!("plain {t}")), "[B4] {t} lost x_plain");
        let f = items.iter().find(|it| it["id"] == json!(i)).unwrap_or_else(|| panic!("{t} not in the feed"));
        assert_eq!(f["x_future"], future, "[B4] {t} lost x_future in the feed");
    }
    // A create draft's unknown fields come through approval.
    let parents: HashMap<&'static str, String> = made.iter().cloned().collect();
    for (t, _) in TYPES {
        let mut content = body_for(t, &parents, 50);
        content["x_from_draft"] = json!({"t": t});
        let d = ts.post("/api/v1/households/home/drafts", b(&w.owner), &json!({"record_type": t, "content": content})).await;
        assert_eq!(d.code(), 201, "{t}: {}", String::from_utf8_lossy(&d.body));
        let r = ts.post(&format!("/api/v1/households/home/drafts/{}/done", id(&d.json)), b(&w.owner), &json!({})).await;
        assert_eq!(r.code(), 200, "{t}: {}", String::from_utf8_lossy(&r.body));
        let g = ts.get(&url(t, &id(&r.json)), b(&w.member)).await;
        assert_eq!(g.json["x_from_draft"], json!({"t": t}), "[B4] a create draft's unknown field was lost on {t}");
    }
    let out = homebrew_server::testkit::TempDir::new("export");
    let dest = out.path().join("x");
    homebrew_server::backup::export(&ts.state, &w.owner.username, &dest).await.unwrap();
    let text = std::fs::read_to_string(dest.join("export.json")).unwrap();
    for (t, _) in TYPES {
        assert!(text.contains(&format!("plain {t}")), "[B4] the export lost {t}'s unknown field");
    }
    // Known fields always win over an unknown key of the same name.
    let r = ts.post("/api/v1/households/home/pets", b(&w.owner), &json!({"name": "Real", "pet_type": "Cat", "extensions": {"name": "fake"}})).await;
    assert_eq!(r.json["name"], "Real");
    assert!(rewrites >= 17 * 3 + 20, "[B19] only {rewrites} rewrites ran");
}
