//! Every list pages completely: each record exactly once, across pages, when many records share
//! a sort value (integer `position`, a date, an empty one). Found by the kill-loop drill (B18):
//! a text cursor never matched an integer sort column, so paging stopped after the first page.
#![allow(non_snake_case)]

mod common;
use common::*;
use std::collections::{HashMap, HashSet};

#[tokio::test(flavor = "multi_thread")]
async fn TestListsPageCompletely() {
    let w = world();
    let ts = &w.ts;
    let (_, key) = ts.mint(&w.owner, "api", &["read", "draft", "write"], &["*"], &["private", "household"]);
    let cred = Cred::Bearer(&key);
    let base: HashMap<&'static str, String> = make_all(ts, cred, "home", "household", 0).await.into_iter().collect();
    const N: usize = 120;
    let mut pages_seen = 0;
    for (t, pl) in TYPES {
        let mut want: HashSet<String> = ts.get(&format!("/api/v1/households/home/{pl}?limit=200&include_archived=true"), cred).await.json[pl.replace('-', "_")]
            .as_array()
            .unwrap()
            .iter()
            .map(|r| r["id"].as_str().unwrap().to_string())
            .collect();
        for n in 0..N {
            let mut body = body_for(t, &base, 0);
            // Same sort values every time (position 0, one date), names kept unique where they must be.
            if let Some(o) = body.as_object_mut() {
                if o.contains_key("position") {
                    o.insert("position".into(), json!(0));
                }
                if ["room", "feature"].contains(t) {
                    o.insert("name".into(), json!(format!("Same {n}")));
                }
            }
            if !["room", "feature", "work_log", "completion", "vet_visit", "project_entry", "task", "material", "research_note"].contains(t) {
                body["visibility"] = json!("household");
            }
            let r = ts.post(&format!("/api/v1/households/home/{pl}"), cred, &body).await;
            assert_eq!(r.code(), 201, "{t}: {}", String::from_utf8_lossy(&r.body));
            want.insert(id(&r.json));
        }
        let mut got: Vec<String> = vec![];
        let mut cursor: Option<String> = None;
        loop {
            let mut p = format!("/api/v1/households/home/{pl}?limit=37&include_archived=true");
            if let Some(c) = &cursor {
                p.push_str(&format!("&cursor={c}"));
            }
            let r = ts.get(&p, cred).await;
            assert_eq!(r.code(), 200, "{p}: {}", String::from_utf8_lossy(&r.body));
            got.extend(r.json[pl.replace('-', "_")].as_array().unwrap().iter().map(|r| r["id"].as_str().unwrap().to_string()));
            pages_seen += 1;
            match r.json["next_cursor"].as_str() {
                Some(c) => cursor = Some(c.to_string()),
                None => break,
            }
        }
        let set: HashSet<String> = got.iter().cloned().collect();
        assert_eq!(set.len(), got.len(), "{t}: a record came back twice while paging");
        assert_eq!(set, want, "{t}: paging lost {} of {} records", want.difference(&set).count(), want.len());
    }
    assert!(pages_seen >= 17 * 4, "only {pages_seen} pages read");
    // A cursor that isn't one of ours is refused.
    for bad in ["x", "aTox", &homebrew_server::util::b64url(b"q:1|01a2938a-46b7-76e6-a65c-d77b07b6cf79")] {
        assert_eq!(ts.get(&format!("/api/v1/households/home/tasks?cursor={bad}"), cred).await.code(), 400, "{bad}");
    }
}
