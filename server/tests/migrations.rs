//! [B16] CypherLog's migrations re-run safely after a crash between applying and recording.
//! Alone in its own test binary: it sets the crate's process-wide crash switch.
#![allow(non_snake_case)]

mod common;
use common::*;

fn schema(ts: &TestServer) -> Vec<String> {
    ts.sql(|c| {
        let mut st = c.prepare("SELECT type || ' ' || name || ' ' || coalesce(sql, '') FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").unwrap();
        st.query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap()
    })
}

#[tokio::test]
async fn TestInvMigrationsRerunnable() {
    use homebrew_server::testkit::TempDir;
    let clean = TestServer::new(cypherlog::app());
    let want = schema(&clean);
    drop(clean);
    let ids: Vec<&'static str> = homebrew_server::migrations::CRATE.iter().map(|m| m.id).chain(cypherlog::app().migrations.iter().map(|m| m.id)).collect();
    let own: Vec<&str> = cypherlog::app().migrations.iter().map(|m| m.id).collect();
    assert!(!own.is_empty());
    let mut crashed = 0;
    for (i, crash_at) in ids.iter().enumerate() {
        if !own.contains(crash_at) {
            continue;
        }
        let dir = TempDir::new("migr");
        let mut cfg = homebrew_server::config::Config::for_app("cypherlog");
        cfg.public_url = homebrew_server::testkit::PUBLIC_URL.into();
        *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = Some(crash_at.to_string());
        let res = TestServer::start(cypherlog::app(), cfg.clone(), dir, homebrew_server::clock::Clock::fake());
        *homebrew_server::db::FAIL_AFTER_APPLY.lock().unwrap() = None;
        let (err, dir) = match res {
            Err(e) => e,
            Ok(_) => panic!("[B16] the injected crash after {crash_at} didn't stop startup"),
        };
        assert!(err.contains(crash_at), "{err}");
        {
            let c = rusqlite::Connection::open(dir.path().join("cypherlog.db")).unwrap();
            let applied: Vec<String> = c.prepare("SELECT id FROM schema_migrations ORDER BY rowid").unwrap().query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap();
            assert_eq!(applied, ids[..i].iter().map(|s| s.to_string()).collect::<Vec<_>>(), "[B16] after a crash in {crash_at}");
            let tables = match *crash_at {
                "cypherlog_0001" => "'properties', 'maintenance', 'record_files', 'due_notices'",
                "cypherlog_0002" => "'payment_receipts', 'idx_payment_receipts_once', 'idx_payment_receipts_record'",
                other => panic!("[B19] say what {other} makes"),
            };
            assert!(want.iter().any(|w| w.contains(tables.split('\'').nth(1).unwrap())), "[B19]");
            let has: i64 = c.query_row(&format!("SELECT count(*) FROM sqlite_master WHERE name IN ({tables})"), [], |r| r.get(0)).unwrap();
            assert_eq!(has, 0, "[B16] {crash_at} left tables behind");
        }
        let ts = TestServer::start(cypherlog::app(), cfg, dir, homebrew_server::clock::Clock::fake()).map_err(|e| e.0).expect("[B16] restart after the crash");
        assert_eq!(schema(&ts), want, "[B16] after recovering from a crash in {crash_at}");
        let p = ts.person("olive", false);
        ts.household("home", &p);
        assert_eq!(ts.post("/api/v1/households/home/pets", b(&p), &json!({"name": "Rex", "pet_type": "Dog"})).await.code(), 201);
        crashed += 1;
    }
    assert_eq!(crashed, own.len(), "[B19] not every CypherLog migration was crashed");
}
