//! [B1] Hidden is the same as missing, over every CypherLog route, record type and caller kind
//! (INVARIANTS Part B, B1; B §16 rule 1).
#![allow(non_snake_case)]

mod common;
use common::*;
use homebrew_server::testkit::{fill, hidden_equals_missing_sweep, HiddenWorld};

/// Parent-id list filters per plural (SCHEMA §3.1), and the type each one names.
const ID_FILTERS: &[(&str, &str, &str)] = &[
    ("rooms", "property_id", "property"),
    ("features", "property_id", "property"),
    ("items", "property_id", "property"),
    ("items", "room_id", "room"),
    ("work-logs", "company_id", "company"),
    ("maintenance", "property_id", "property"),
    ("maintenance", "item_id", "item"),
    ("maintenance", "vehicle_id", "vehicle"),
    ("maintenance", "feature_id", "feature"),
    ("maintenance", "pet_id", "pet"),
    ("completions", "maintenance_id", "maintenance"),
    ("vet-visits", "pet_id", "pet"),
    ("projects", "property_id", "property"),
    ("project-entries", "project_id", "project"),
    ("tasks", "project_id", "project"),
    ("materials", "project_id", "project"),
    ("research-notes", "project_id", "project"),
    ("utility-readings", "property_id", "property"),
    ("utility-readings", "company_id", "company"),
];

/// History takes these types.
const HISTORY: &[&str] = &["item", "vehicle", "feature", "pet"];

async fn compare(ts: &TestServer, cred: Cred<'_>, label: &str, a_path: &str, z_path: &str) -> usize {
    let a = ts.get(a_path, cred).await;
    let z = ts.get(z_path, cred).await;
    assert_eq!((a.code(), &a.body), (z.code(), &z.body), "[B1] {label}: {a_path} differs from a missing id");
    1
}

#[tokio::test]
async fn TestInvHiddenEqualsMissingSweep() {
    let w = world();
    let ts = &w.ts;
    // Hidden kind 1: another member's private records (children are private with their parent).
    let private = make_all(ts, b(&w.owner), "home", "private", 1).await;
    // Hidden kind 2: another household's records.
    let away = make_all(ts, b(&w.stranger), "away", "household", 1).await;
    // Hidden kind 3: soft-deleted household records, seen by a member who may not restore them.
    let deleted = make_all(ts, b(&w.owner), "home", "household", 2).await;
    // Every top-level record, so nothing visible still points at a deleted one.
    for t in ["property", "item", "vehicle", "company", "maintenance", "warranty", "pet", "project", "utility_reading"] {
        let r = ts.delete(&format!("/api/v1/households/home/{}/{}", plural(t), of(&deleted, t)), b(&w.owner)).await;
        assert_eq!(r.code(), 204, "delete {t}");
    }
    let mut n = 0;
    for viewer in [&w.member, &w.reader] {
        for set in [&private, &deleted] {
            let hw = HiddenWorld {
                slug: "home".into(),
                other_slug: "away".into(),
                viewer: viewer.clone(),
                owner: w.owner.clone(),
                admin: w.admin.clone(),
                hidden: set.iter().map(|(t, i)| (*t, plural(t), i.clone(), of(&away, t))).collect(),
            };
            n += hidden_equals_missing_sweep(ts, &hw).await;
        }
    }
    // Hidden kind 4: a household record seen through the owner's own token that allows only
    // `private`, and through a peer_app token (cards only).
    let visible = make_all(ts, b(&w.owner), "home", "household", 3).await;
    let (_, narrow) = ts.mint(&w.owner, "api", &["read", "draft", "write"], &["*"], &["private"]);
    let (_, peer) = ts.mint(&w.owner, "peer_app", &["read"], &["*"], &["private"]);
    for (t, i) in &visible {
        let missing = homebrew_server::util::new_id();
        let pl = plural(t);
        for (label, tok) in [("private-only token", &narrow), ("private-only peer token", &peer)] {
            for p in [
                format!("/api/v1/households/home/{pl}/{{id}}"),
                "/api/v1/cards/cypherlog:{t}:{id}".to_string(),
                "/api/v1/records/cypherlog:{t}:{id}".to_string(),
                "/api/v1/links?ref=cypherlog:{t}:{id}".to_string(),
            ] {
                let a = fill(&p.replace("{t}", t), &[("id", i)]).replace("%7Bid%7D", i);
                let a = a.replace("{id}", i);
                let z = p.replace("{t}", t).replace("{id}", &missing);
                n += compare(ts, Cred::Bearer(tok), label, &a, &z).await;
            }
        }
    }
    // CypherLog's own routes and filters, for every hidden kind and caller.
    let missing = homebrew_server::util::new_id();
    let callers: Vec<(&str, String)> = vec![
        ("member", w.member.session.clone()),
        ("reader", w.reader.session.clone()),
        ("admin", w.admin.session.clone()),
        ("member api", ts.mint(&w.member, "api", &["read", "draft", "write"], &["*"], &["private", "household"]).1),
        ("member mcp", ts.mint(&w.member, "mcp", &["read", "draft"], &["*"], &["private", "household"]).1),
    ];
    for (label, tok) in &callers {
        let cred = Cred::Bearer(tok);
        for (set, slug) in [(&private, "home"), (&away, "away"), (&deleted, "home")] {
            for (pl, key, t) in ID_FILTERS {
                let hidden = of(set, t);
                n += compare(
                    ts,
                    cred,
                    label,
                    &format!("/api/v1/households/{slug}/{pl}?{key}={hidden}"),
                    &format!("/api/v1/households/{slug}/{pl}?{key}={missing}"),
                )
                .await;
            }
            for t in HISTORY {
                n += compare(
                    ts,
                    cred,
                    label,
                    &format!("/api/v1/households/{slug}/history?ref=cypherlog:{t}:{}", of(set, t)),
                    &format!("/api/v1/households/{slug}/history?ref=cypherlog:{t}:{missing}"),
                )
                .await;
            }
            for (t, i) in set {
                if ["item", "vehicle", "feature"].contains(t) {
                    n += compare(
                        ts,
                        cred,
                        label,
                        &format!("/api/v1/households/{slug}/warranties?covers=cypherlog:{t}:{i}"),
                        &format!("/api/v1/households/{slug}/warranties?covers=cypherlog:{t}:{missing}"),
                    )
                    .await;
                }
            }
            n += compare(
                ts,
                cred,
                label,
                &format!("/api/v1/households/{slug}/projects/{}/summary", of(set, "project")),
                &format!("/api/v1/households/{slug}/projects/{missing}/summary"),
            )
            .await;
        }
    }
    // MCP tools answer a hidden record exactly as a missing one.
    let (_, mcp_tok) = ts.mint(&w.member, "mcp", &["read", "draft"], &["*"], &["private", "household"]);
    for (set, slug) in [(&private, "home"), (&away, "away"), (&deleted, "home")] {
        for (t, i) in set {
            let r = format!("cypherlog:{t}:{i}");
            let m = format!("cypherlog:{t}:{missing}");
            for (tool, a, z) in [
                ("get", json!({"ref": r}), json!({"ref": m})),
                ("get_card", json!({"ref": r}), json!({"ref": m})),
                ("list_links", json!({"ref": r}), json!({"ref": m})),
                ("record_history", json!({"household": slug, "ref": r}), json!({"household": slug, "ref": m})),
            ] {
                let x = mcp(ts, &mcp_tok, tool, a).await;
                let y = mcp(ts, &mcp_tok, tool, z).await;
                assert_eq!(x, y, "[B1] mcp {tool} on a hidden {t} differs from a missing one");
                n += 1;
            }
        }
        let x = mcp(ts, &mcp_tok, "project_summary", json!({"household": slug, "project_id": of(set, "project")})).await;
        let y = mcp(ts, &mcp_tok, "project_summary", json!({"household": slug, "project_id": missing})).await;
        assert_eq!(x, y, "[B1] mcp project_summary on a hidden project");
        n += 1;
    }
    // Floor (B19): every type, both sweeps, every caller.
    assert!(n >= 2000, "[B19] the sweep made only {n} comparisons");
}

/// Routes the sweep doesn't drive, each with why it can never touch a CypherLog record.
const EXCLUDED: &[(&str, &str)] = &[
    ("/api/v1/households/{slug}/members/{user_id}", "household membership, crate auth suite"),
    ("/api/v1/households/{slug}/invitations/{id}", "invitations, crate auth suite"),
    ("/api/v1/households/{slug}/drafts/{id}", "drafts, crate sweep (a draft is not a record until approved)"),
    ("/api/v1/households/{slug}/drafts/{id}/done", "drafts, crate sweep"),
    ("/api/v1/auth/tokens/{id}", "the caller's own tokens"),
    ("/api/v1/me/devices/{id}", "the caller's own trusted devices"),
    ("/api/v1/me/nostr-keys/{pubkey}", "the caller's own keys"),
    ("/api/v1/me/notifications/channels/{id}", "the caller's own channels"),
    ("/api/v1/me/notifications/channels/{id}/test", "the caller's own channels"),
    ("/api/v1/me/notifications/channels/{id}/verify", "the caller's own channels"),
    ("/api/v1/households/{slug}/payments/receipts/{id}", "receipts on payments, TestInvReceiptsFollowTheirPayment (payments.rs)"),
    ("/api/v1/me/peer-tokens/{id}", "the caller's own peer tokens"),
    ("/api/v1/admin/credentials/{id}", "server credentials, admin only"),
];

#[tokio::test]
async fn TestInvSweepCoversEveryRouteAndType() {
    let w = world();
    let ts = &w.ts;
    let mut uncovered = vec![];
    let mut driven = 0;
    for e in &ts.routes {
        let p = e.path.as_str();
        if p.matches('{').count() == p.matches("{slug}").count() {
            continue;
        }
        let by_sweep = TYPES.iter().any(|(_, pl)| p.contains(&format!("/{pl}/{{id}}"))) || p.contains("{ref}");
        if by_sweep {
            driven += 1;
        } else if !EXCLUDED.iter().any(|(x, _)| *x == p) {
            uncovered.push(format!("{} {p}", e.method));
        }
    }
    assert!(uncovered.is_empty(), "[B1] routes with an id that the sweep neither drives nor excludes: {uncovered:?}");
    // Each type: read, edit, delete, restore, links add and remove, files; plus refs.
    assert!(driven >= 17 * 7, "[B19] the sweep drives only {driven} routes");
    for (x, why) in EXCLUDED {
        assert!(ts.routes.iter().any(|e| e.path == *x), "stale exclusion {x} ({why})");
    }
    // Every registered record type is in the sweep's list, and the reverse.
    let registered: Vec<&str> = cypherlog::app().records.iter().map(|r| r.name).collect();
    assert_eq!(registered, TYPES.iter().map(|(t, _)| *t).collect::<Vec<_>>(), "[B1] the sweep's type list is out of date");
    // Query-string routes that take an id are driven by the sweep's own loops.
    for (pl, key, _) in ID_FILTERS {
        let rt = cypherlog::app().record_by_plural(pl).map(|r| r.filters.contains(key) || *key == "property_id");
        assert_eq!(rt, Some(true), "{pl}?{key} is not a filter");
    }
}
