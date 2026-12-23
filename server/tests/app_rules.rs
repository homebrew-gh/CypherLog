//! CypherLog's own rules: [C1] children follow their parent, [C2] references never point at a
//! narrower audience, [C4] the server never writes to relays, [C5] files match their name and
//! follow their record. B16 is in `migrations.rs`: it sets a process-wide crash switch.
#![allow(non_snake_case)]

mod common;
use common::*;
use std::collections::{BTreeMap, HashMap};

const P: &str = "/api/v1/households/home";

fn ver(ts: &TestServer, t: &str, i: &str) -> i64 {
    let tbl = cypherlog::app().record(t).unwrap().table;
    ts.count(&format!("SELECT version FROM {tbl} WHERE id = '{i}'"))
}

fn row(ts: &TestServer, t: &str, i: &str) -> Option<(String, String, bool)> {
    let tbl = cypherlog::app().record(t).unwrap().table;
    ts.sql(|c| {
        use rusqlite::OptionalExtension;
        c.query_row(&format!("SELECT owner_user_id, visibility, deleted_utc IS NOT NULL FROM {tbl} WHERE id = ?1"), [i], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).optional().unwrap()
    })
}

/// Parents nothing else points at, with their child types; and a property with rooms and features.
async fn families(w: &World) -> Vec<(&'static str, String, Vec<(&'static str, String)>)> {
    let ts = &w.ts;
    let made = make_all(ts, b(&w.member), "home", "household", 1).await;
    let parents: HashMap<&'static str, String> = made.iter().cloned().collect();
    let prop = id(&ts.post(&format!("{P}/properties"), b(&w.owner), &json!({"name": "Cabin", "visibility": "household"})).await.json);
    let mut out = vec![];
    for (parent, kids) in [
        ("company", vec!["work_log"]),
        ("maintenance", vec!["completion"]),
        ("pet", vec!["vet_visit"]),
        ("project", vec!["project_entry", "task", "material", "research_note"]),
        ("property", vec!["room", "feature"]),
    ] {
        // The owner makes the parent; the member (a contributor) adds the children (P4).
        let pid = if parent == "property" {
            prop.clone()
        } else {
            let mut body = body_for(parent, &parents, 3);
            body["visibility"] = json!("household");
            let r = ts.post(&format!("{P}/{}", plural(parent)), b(&w.owner), &body).await;
            assert_eq!(r.code(), 201, "{parent}: {}", String::from_utf8_lossy(&r.body));
            id(&r.json)
        };
        let mut ps = parents.clone();
        ps.insert(parent, pid.clone());
        let mut children = vec![];
        for k in kids {
            for n in 0..2 {
                let r = ts.post(&format!("{P}/{}", plural(k)), b(&w.member), &body_for(k, &ps, 10 + n)).await;
                assert_eq!(r.code(), 201, "{k}: {}", String::from_utf8_lossy(&r.body));
                children.push((k, id(&r.json)));
            }
        }
        out.push((parent, pid, children));
    }
    out
}

#[tokio::test]
async fn TestInvChildrenFollowParent() {
    let w = world();
    let ts = &w.ts;
    let fams = families(&w).await;
    let mut checks = 0;
    let follows = |what: &str, parent: &str, pid: &str, kids: &[(&'static str, String)], checks: &mut usize| {
        let (po, pv, pd) = row(ts, parent, pid).unwrap();
        for (k, kid) in kids {
            let Some((ko, kv, kd)) = row(ts, k, kid) else { panic!("[C1] {what}: {k} {kid} vanished") };
            assert_eq!((&ko, &kv), (&po, &pv), "[C1] {what}: {k} doesn't follow its {parent}");
            assert_eq!(kd, pd, "[C1] {what}: {k}'s deletion doesn't follow its {parent}");
            *checks += 1;
        }
    };
    for (parent, pid, kids) in &fams {
        let one = format!("{P}/{}/{pid}", plural(parent));
        // Created by the member, owned by the parent's owner.
        follows("create", parent, pid, kids, &mut checks);
        for (k, kid) in kids {
            assert_eq!(row(ts, k, kid).unwrap().0, w.owner.id, "[C1] a contributor's {k} isn't owned by the parent's owner");
            // A child can't choose its own audience.
            let r = ts.patch(&format!("{P}/{}/{kid}", plural(k)), b(&w.owner), &json!({"expected_version": ver(ts, k, kid), "visibility": "private"})).await;
            assert_eq!(r.code(), 400, "[C1] a {k} changed its own visibility");
        }
        if *parent != "property" {
            // Narrow by PATCH, widen by an approved draft.
            let r = ts.patch(&one, b(&w.owner), &json!({"expected_version": ver(ts, parent, pid), "visibility": "private"})).await;
            assert_eq!(r.code(), 200, "{parent}: {}", String::from_utf8_lossy(&r.body));
            follows("narrow", parent, pid, kids, &mut checks);
            for (k, kid) in kids {
                assert_eq!(ts.get(&format!("{P}/{}/{kid}", plural(k)), b(&w.member)).await.code(), 404, "[C1] the member still sees a narrowed {parent}'s {k}");
            }
            let d = ts.post(&format!("{P}/drafts"), b(&w.owner), &json!({"record_type": parent, "target_id": pid, "content": {"visibility": "household"}})).await;
            assert_eq!(d.code(), 201, "{}", String::from_utf8_lossy(&d.body));
            assert_eq!(ts.post(&format!("{P}/drafts/{}/done", id(&d.json)), b(&w.owner), &json!({})).await.code(), 200);
            follows("widen by draft", parent, pid, kids, &mut checks);
        }
        // Soft delete hides the children as the parent is hidden; restore brings them back.
        assert_eq!(ts.delete(&one, b(&w.owner)).await.code(), 204);
        follows("soft delete", parent, pid, kids, &mut checks);
        for (k, kid) in kids {
            assert_eq!(ts.get(&format!("{P}/{}/{kid}", plural(k)), b(&w.member)).await.code(), 404);
        }
        assert_eq!(ts.post(&format!("{one}/restore"), b(&w.owner), &json!({})).await.code(), 200);
        follows("restore", parent, pid, kids, &mut checks);
    }
    // Hard delete takes every child and records a removal for each.
    for (parent, pid, kids) in &fams {
        let r = ts.delete(&format!("{P}/{}/{pid}?hard=true", plural(parent)), b(&w.owner)).await;
        assert_eq!(r.code(), 204, "{parent}: {}", String::from_utf8_lossy(&r.body));
        for (k, kid) in kids {
            assert!(row(ts, k, kid).is_none(), "[C1] hard-deleting a {parent} left its {k}");
            assert_eq!(ts.count(&format!("SELECT count(*) FROM record_removals WHERE record_id = '{kid}' AND reason = 'hard_delete'")), 1, "[C1] no removal recorded for a hard-deleted {k}");
            checks += 1;
        }
    }
    // 14 children through 5 stages, the property's 4 through 3, then 18 hard deletes.
    assert!(checks >= 14 * 5 + 4 * 3 + 18, "[B19] only {checks} parent/child checks");
}

#[tokio::test]
async fn TestInvParentNarrowingRemovesChildrenFromFeed() {
    let w = world();
    let ts = &w.ts;
    let fams = families(&w).await;
    let mut copy = BTreeMap::new();
    let (items, mut cursor, _) = ts.feed_all(b(&w.member), "home", 7).await;
    homebrew_server::testkit::apply_feed(&mut copy, &items);
    let mut gone = 0;
    for (parent, pid, kids) in &fams {
        if *parent == "property" {
            continue;
        }
        for (k, kid) in kids {
            assert!(copy.contains_key(&format!("cypherlog:{k}:{kid}")), "{k} not in the member's copy");
        }
        let r = ts.patch(&format!("{P}/{}/{pid}", plural(parent)), b(&w.owner), &json!({"expected_version": ver(ts, parent, pid), "visibility": "private"})).await;
        assert_eq!(r.code(), 200);
        let (items, c, _) = ts.feed_from(b(&w.member), "home", 3, Some(cursor.clone())).await;
        cursor = c;
        homebrew_server::testkit::apply_feed(&mut copy, &items);
        assert!(!copy.contains_key(&format!("cypherlog:{parent}:{pid}")), "[C1] the narrowed {parent} stayed in the member's copy");
        for (k, kid) in kids {
            assert!(!copy.contains_key(&format!("cypherlog:{k}:{kid}")), "[C1] a narrowed {parent}'s {k} stayed in the member's copy");
            gone += 1;
        }
        // Each child took its own change number.
        let tbl = cypherlog::app().record(kids[0].0).unwrap().table;
        let seqs = ts.count(&format!("SELECT count(DISTINCT change_seq) FROM {tbl} WHERE id IN ({})", kids.iter().filter(|(k, _)| cypherlog::app().record(k).unwrap().table == tbl).map(|(_, i)| format!("'{i}'")).collect::<Vec<_>>().join(",")));
        assert!(seqs >= 2, "[C1] children of a narrowed {parent} share a change number");
    }
    // The copy equals a fresh listing.
    let (fresh, _, _) = ts.feed_all(b(&w.member), "home", 50).await;
    let mut want = BTreeMap::new();
    homebrew_server::testkit::apply_feed(&mut want, &fresh);
    assert_eq!(copy.keys().collect::<Vec<_>>(), want.keys().collect::<Vec<_>>(), "[C1] the followed copy and a fresh listing differ");
    assert!(gone >= 14, "[B19] only {gone} children left the feed");
}

// ---- C2 ----

fn unknown_ref() -> Value {
    json!({"error": "validation error: unknown record reference"})
}

#[tokio::test]
async fn TestInvReferenceAudienceRule() {
    let w = world();
    let ts = &w.ts;
    // Targets narrower than a household record: Olive's private ones, Max's private ones, deleted
    // ones, another household's.
    let olive_priv: HashMap<_, _> = make_all(ts, b(&w.owner), "home", "private", 1).await.into_iter().collect();
    let max_priv: HashMap<_, _> = make_all(ts, b(&w.member), "home", "private", 2).await.into_iter().collect();
    let gone: HashMap<_, _> = make_all(ts, b(&w.owner), "home", "household", 3).await.into_iter().collect();
    let away: HashMap<_, _> = make_all(ts, b(&w.stranger), "away", "household", 4).await.into_iter().collect();
    let hh: HashMap<_, _> = make_all(ts, b(&w.owner), "home", "household", 5).await.into_iter().collect();
    for t in ["item", "maintenance", "project", "vehicle", "property", "pet"] {
        assert_eq!(ts.delete(&format!("{P}/{}/{}", plural(t), gone[t]), b(&w.owner)).await.code(), 204);
    }
    let missing = homebrew_server::util::new_id();
    // Every placement column and the target type it names.
    let placements: &[(&str, &str, &str)] = &[
        ("item", "property_id", "property"),
        ("item", "room_id", "room"),
        ("maintenance", "item_id", "item"),
        ("maintenance", "vehicle_id", "vehicle"),
        ("maintenance", "feature_id", "feature"),
        ("maintenance", "pet_id", "pet"),
        ("project", "property_id", "property"),
    ];
    let base = |t: &str| -> Value {
        match t {
            "item" => json!({"name": "Thing", "visibility": "household"}),
            "maintenance" => json!({"description": "Do it", "frequency_value": 1, "frequency_unit": "months", "visibility": "household"}),
            _ => json!({"name": "Plan", "visibility": "household"}),
        }
    };
    let mut n = 0;
    for (t, col, target) in placements {
        for (what, set) in [("Olive's private", &olive_priv), ("Max's private", &max_priv), ("a deleted", &gone), ("another household's", &away)] {
            let tid = &set[target];
            if what == "a deleted" && !["item", "vehicle", "property", "pet"].contains(target) && *target != "room" && *target != "feature" {
                continue;
            }
            // Create, edit and draft approval, each against the same request naming a missing id.
            let mut h = base(t);
            h[*col] = json!(tid);
            let mut m = base(t);
            m[*col] = json!(missing);
            let (a, z) = (ts.post(&format!("{P}/{}", plural(t)), b(&w.owner), &h).await, ts.post(&format!("{P}/{}", plural(t)), b(&w.owner), &m).await);
            assert_eq!((a.code(), &a.body), (z.code(), &z.body), "[C2] create a household {t} with {col} = {what} {target}");
            assert_eq!(a.json, unknown_ref(), "[C2] create {t} {col} {what}");
            let one = format!("{P}/{}/{}", plural(t), hh[t]);
            let v = ver(ts, t, &hh[t]);
            // A schedule has at most one subject, so the edit clears the others.
            let edit = |id: &str| {
                let mut e = json!({"expected_version": v, *col: id});
                if *t == "maintenance" {
                    for other in ["item_id", "vehicle_id", "feature_id", "pet_id"] {
                        if other != *col {
                            e[other] = Value::Null;
                        }
                    }
                }
                e
            };
            let (a, z) = (ts.patch(&one, b(&w.owner), &edit(tid)).await, ts.patch(&one, b(&w.owner), &edit(&missing)).await);
            assert_eq!((a.code(), &a.body), (z.code(), &z.body), "[C2] edit a household {t}'s {col} to {what} {target}");
            assert_eq!(a.json, unknown_ref());
            let owner = &w.owner;
            let draft = |body: Value| async move {
                let d = ts.post(&format!("{P}/drafts"), b(owner), &json!({"record_type": t, "content": body})).await;
                ts.post(&format!("{P}/drafts/{}/done", id(&d.json)), b(owner), &json!({})).await
            };
            let (a, z) = (draft(h.clone()).await, draft(m.clone()).await);
            assert_eq!((a.code(), &a.body), (z.code(), &z.body), "[C2] approve a household {t} with {col} = {what} {target}");
            n += 3;
        }
    }
    // Links: a household record linking to anything narrower answers as missing.
    for (what, set) in [("Olive's private", &olive_priv), ("Max's private", &max_priv), ("another household's", &away)] {
        for target in ["item", "vehicle", "pet", "project", "company"] {
            let links = format!("{P}/warranties/{}/links", hh["warranty"]);
            let a = ts.post(&links, b(&w.owner), &json!({"ref": format!("cypherlog:{target}:{}", set[target]), "relation": "covers"})).await;
            let z = ts.post(&links, b(&w.owner), &json!({"ref": format!("cypherlog:{target}:{missing}"), "relation": "covers"})).await;
            assert_eq!((a.code(), &a.body), (z.code(), &z.body), "[C2] a household warranty covering {what} {target}");
            n += 1;
        }
    }
    // A private record may name its owner's own private records and household ones, never
    // another member's private ones.
    let r = ts.post(&format!("{P}/items"), b(&w.owner), &json!({"name": "Mine", "visibility": "private", "room_id": olive_priv["room"]})).await;
    assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
    let r = ts.post(&format!("{P}/items"), b(&w.owner), &json!({"name": "Mine", "visibility": "private", "property_id": hh["property"]})).await;
    assert_eq!(r.code(), 201);
    let r = ts.post(&format!("{P}/maintenance"), b(&w.owner), &json!({"description": "x", "frequency_value": 1, "frequency_unit": "days", "visibility": "private", "item_id": max_priv["item"]})).await;
    assert_eq!(r.json, unknown_ref(), "[C2] a private record named another member's private one");
    assert!(n >= 60, "[B19] only {n} reference checks");
}

#[tokio::test]
async fn TestInvNarrowingAReferencedRecordIsRefused() {
    let w = world();
    let ts = &w.ts;
    let made: HashMap<_, _> = make_all(ts, b(&w.owner), "home", "household", 1).await.into_iter().collect();
    let link = ts.post(&format!("{P}/warranties/{}/links", made["warranty"]), b(&w.owner), &json!({"ref": format!("cypherlog:vehicle:{}", made["vehicle"]), "relation": "covers"})).await;
    assert_eq!(link.code(), 201);
    // Each target with what points at it: a placement column or a link.
    for (t, why) in [("property", "an item and a project are placed in it"), ("item", "a schedule's subject"), ("vehicle", "a warranty covers it")] {
        let one = format!("{P}/{}/{}", plural(t), made[t]);
        let r = ts.patch(&one, b(&w.owner), &json!({"expected_version": ver(ts, t, &made[t]), "visibility": "private"})).await;
        assert_eq!((r.code(), r.json.clone()), (409, json!({"error": "conflict"})), "[C2] narrowing a {t} that household records name ({why})");
        assert_eq!(row(ts, t, &made[t]).unwrap().1, "household");
        // The same through a draft.
        let d = ts.post(&format!("{P}/drafts"), b(&w.owner), &json!({"record_type": t, "target_id": made[t], "content": {"visibility": "private"}})).await;
        let r = ts.post(&format!("{P}/drafts/{}/done", id(&d.json)), b(&w.owner), &json!({})).await;
        assert_eq!(r.code(), 409, "[C2] narrowing a referenced {t} by draft");
    }
    // Once the references are gone (the referrers narrowed first), narrowing works.
    let v = ver(ts, "maintenance", &made["maintenance"]);
    assert_eq!(ts.patch(&format!("{P}/maintenance/{}", made["maintenance"]), b(&w.owner), &json!({"expected_version": v, "visibility": "private"})).await.code(), 200);
    let r = ts.patch(&format!("{P}/items/{}", made["item"]), b(&w.owner), &json!({"expected_version": ver(ts, "item", &made["item"]), "visibility": "private"})).await;
    assert_eq!(r.code(), 200, "{}", String::from_utf8_lossy(&r.body));
    assert_eq!(ts.delete(&format!("{P}/warranties/{}/links?ref=cypherlog:vehicle:{}&relation=covers", made["warranty"], made["vehicle"]), b(&w.owner)).await.code(), 204);
    let r = ts.patch(&format!("{P}/vehicles/{}", made["vehicle"]), b(&w.owner), &json!({"expected_version": ver(ts, "vehicle", &made["vehicle"]), "visibility": "private"})).await;
    assert_eq!(r.code(), 200);
}

// ---- C4 ----

#[test]
fn TestInvServerNeverPublishesRecords() {
    // CypherLog's own code has no Nostr or relay client at all; the only outgoing Nostr traffic is
    // the crate's NIP-17 notifications (guarded by the crate's tests).
    let src = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut files = 0;
    for e in std::fs::read_dir(&src).unwrap() {
        let p = e.unwrap().path();
        let text = std::fs::read_to_string(&p).unwrap();
        for bad in ["nostr::", "use nostr", "wss://", "ws://", "EventBuilder", "Client::new", "relay_pool", "publish", "send_event", "tungstenite"] {
            assert!(!text.contains(bad), "[C4] {} uses {bad:?}", p.display());
        }
        files += 1;
    }
    assert!(files >= 8, "[B19] only {files} source files scanned");
    // And it doesn't depend on a Nostr client outside tests.
    let toml = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("Cargo.toml")).unwrap();
    let deps = toml.split("[dependencies]").nth(1).unwrap().split("\n[").next().unwrap();
    assert!(!deps.contains("nostr"), "[C4] the server depends on a Nostr library");
}

// ---- C5 ----

const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01\x08\x06\0\0\0\x1f\x15\xc4\x89";

fn sha(b: &[u8]) -> String {
    homebrew_server::util::sha256_hex(b)
}

#[tokio::test]
async fn TestInvFileHashMustMatch() {
    let w = world();
    let ts = &w.ts;
    let owner = &w.owner;
    let up = |bytes: &'static [u8], q: String| async move { ts.send_bytes("POST", &format!("{P}/files{q}"), b(owner), Some(bytes), Some("application/octet-stream")).await };
    // A wrong or malformed expect_sha256 stores nothing.
    for q in [format!("?expect_sha256={}", sha(b"other")), "?expect_sha256=xyz".into(), format!("?expect_sha256={}", "0".repeat(64))] {
        let r = up(PNG, q.clone()).await;
        assert_eq!(r.code(), 400, "[C5] {q}");
        assert_eq!(ts.count("SELECT count(*) FROM files") + ts.count("SELECT count(*) FROM file_uploads"), 0, "[C5] a mismatched upload stored something");
    }
    let blobs = || walk(&ts.state.data.as_ref().unwrap().files());
    assert!(blobs().is_empty(), "[C5] a mismatched upload left bytes on disk");
    // A matching one is stored under its hash, and the bytes on disk hash to their name.
    let r = up(PNG, format!("?expect_sha256={}", sha(PNG).to_uppercase())).await;
    assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
    assert_eq!(r.json["sha256"], json!(sha(PNG)));
    for p in blobs() {
        let bytes = std::fs::read(&p).unwrap();
        assert_eq!(p.file_name().unwrap().to_string_lossy(), sha(&bytes), "[C5] {} doesn't match its bytes", p.display());
    }
    // Attaching a hash the caller never uploaded answers as an unknown file, and changes nothing.
    let pet = id(&ts.post(&format!("{P}/pets"), b(&w.member), &json!({"name": "Rex", "pet_type": "Dog", "visibility": "household"})).await.json);
    for h in [sha(PNG), sha(b"never uploaded")] {
        let r = ts.patch(&format!("{P}/pets/{pet}"), b(&w.member), &json!({"expected_version": 1, "files": [{"role": "photo", "sha256": h}]})).await;
        assert_eq!(r.code(), 400, "[C5] attached a file the member didn't upload: {}", String::from_utf8_lossy(&r.body));
    }
    assert_eq!(ts.count("SELECT count(*) FROM record_files"), 0);
}

fn walk(p: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut out = vec![];
    if let Ok(rd) = std::fs::read_dir(p) {
        for e in rd.flatten() {
            let q = e.path();
            if q.is_dir() {
                out.extend(walk(&q));
            } else {
                out.push(q);
            }
        }
    }
    out
}

#[tokio::test]
async fn TestInvFilesFollowTheirRecord() {
    let w = world();
    let ts = &w.ts;
    let html = b"<html><script>alert(1)</script></html>".to_vec();
    let mut n = 0;
    for (bytes, want_type) in [(PNG.to_vec(), "image/png"), (html, "application/octet-stream")] {
        let r = ts.send_bytes("POST", &format!("{P}/files"), b(&w.owner), Some(&bytes), Some("text/html")).await;
        let h = r.json["sha256"].as_str().unwrap().to_string();
        // On a private item and a household item.
        let owner = &w.owner;
        let mk = |vis: &'static str| {
            let h = h.clone();
            async move {
                let r = ts.post(&format!("{P}/items"), b(owner), &json!({"name": "Receipt holder", "visibility": vis, "files": [{"role": "receipt", "sha256": h, "name": "r.bin"}]})).await;
                assert_eq!(r.code(), 201, "{}", String::from_utf8_lossy(&r.body));
                (id(&r.json), r.json["files"][0]["id"].as_str().unwrap().to_string())
            }
        };
        let (priv_item, priv_file) = mk("private").await;
        let (hh_item, hh_file) = mk("household").await;
        let url = |item: &str, f: &str| format!("{P}/items/{item}/files/{f}");
        // The owner gets the bytes, typed from the bytes, never cached as public.
        let r = ts.get(&url(&hh_item, &hh_file), b(&w.member)).await;
        assert_eq!(r.code(), 200);
        assert_eq!(r.body, bytes);
        let ct = r.headers.get("content-type").unwrap().to_str().unwrap().to_string();
        assert_eq!(ct, want_type, "[C5] served as {ct}");
        let cc = r.headers.get("cache-control").map(|v| v.to_str().unwrap().to_string()).unwrap_or_default();
        assert!(!cc.contains("public"), "[C5] a file was cacheable as public: {cc}");
        // Hidden: another member's private record, a file id from another record, a missing one,
        // another household, a deleted record. All the same 404.
        let missing = homebrew_server::util::new_id();
        let want = ts.get(&url(&missing, &missing), b(&w.member)).await;
        assert_eq!(want.code(), 404);
        for (what, p, who) in [
            ("a private record's file", url(&priv_item, &priv_file), &w.member),
            ("another record's file id", url(&hh_item, &priv_file), &w.member),
            ("a missing file id", url(&hh_item, &missing), &w.member),
            ("another household", url(&hh_item, &hh_file).replace("/home/", "/away/"), &w.stranger),
        ] {
            let r = ts.get(&p, b(who)).await;
            assert_eq!((r.code(), &r.body), (want.code(), &want.body), "[C5] {what} differs from a missing file");
            n += 1;
        }
        assert_eq!(ts.delete(&format!("{P}/items/{hh_item}"), b(&w.owner)).await.code(), 204);
        let r = ts.get(&url(&hh_item, &hh_file), b(&w.member)).await;
        assert_eq!((r.code(), &r.body), (want.code(), &want.body), "[C5] a deleted record's file is still served");
        n += 1;
    }
    assert!(n >= 10);
}
