//! [C10] Links with FiatLife: its key reads names and nothing else, and a business's or project's
//! payments are asked for with the viewer's own key, shown only to who can see the record, and
//! never kept (SCHEMA §4.1).
#![allow(non_snake_case)]

mod common;
use common::*;
use std::sync::{Arc, Mutex};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

const P: &str = "/api/v1/households/home";

/// FiatLife, as far as this server knows it: what each key is answered, and what was asked.
#[derive(Default)]
struct Bank {
    answers: Vec<(String, String)>,
    asked: Vec<(String, String)>,
}

async fn bank() -> (u16, Arc<Mutex<Bank>>) {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = l.local_addr().unwrap().port();
    let b: Arc<Mutex<Bank>> = Default::default();
    let b2 = b.clone();
    tokio::spawn(async move {
        while let Ok((mut c, _)) = l.accept().await {
            let mut buf = vec![0u8; 16384];
            let n = c.read(&mut buf).await.unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let path = req.split_whitespace().nth(1).unwrap_or("").to_string();
            let key = req.lines().find_map(|l| l.to_lowercase().starts_with("authorization: bearer ").then(|| l[22..].trim().to_string())).unwrap_or_default();
            let answer = {
                let mut b = b2.lock().unwrap();
                b.asked.push((key.clone(), path));
                b.answers.iter().find(|(k, _)| *k == key).map(|(_, a)| a.clone())
            };
            let (status, body) = answer.map_or(("401 Unauthorized", "{}".to_string()), |a| ("200 OK", a));
            let _ = c.write_all(format!("HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).as_bytes()).await;
        }
    });
    (port, b)
}

struct X {
    ts: TestServer,
    owner: Person,
    member: Person,
    reader: Person,
    stranger: Person,
    bank: Arc<Mutex<Bank>>,
}

async fn setup() -> X {
    let (port, bank) = bank().await;
    let ts = TestServer::with_config(cypherlog::app(), |c| {
        c.peers.insert("fiatlife".into(), format!("http://127.0.0.1:{port}"));
        c.outbound_allow = vec!["127.0.0.1".into()];
    });
    let [owner, member, reader, stranger] = ["olive", "max", "rita", "sam"].map(|n| ts.person(n, false));
    let home = ts.household("home", &owner);
    ts.join(&home, &member, "contributor");
    ts.join(&home, &reader, "reader");
    ts.household("away", &stranger);
    X { ts, owner, member, reader, stranger, bank }
}

impl X {
    async fn connect(&self, p: &Person, key: &str, answer: Value) {
        self.bank.lock().unwrap().answers.push((key.into(), answer.to_string()));
        assert_eq!(self.ts.post("/api/v1/me/peer-tokens", b(p), &json!({"app": "fiatlife", "token": key})).await.code(), 201);
    }
    async fn make(&self, p: &Person, pl: &str, name: &str, vis: &str, more: Value) -> String {
        let mut v = json!({"name": name, "visibility": vis});
        v.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        id(&self.ts.create(b(p), "home", pl, v).await)
    }
    fn peer_key(&self, p: &Person, vis: &[&str]) -> String {
        self.ts.mint(p, "peer_app", &["peer"], &["*"], vis).1
    }
    async fn targets(&self, key: &str, q: &str) -> Vec<Value> {
        let r = self.ts.get(&format!("/api/v1/link-targets?{q}"), Cred::Bearer(key)).await;
        assert_eq!(r.code(), 200, "{q}: {}", r.json);
        r.json["targets"].as_array().unwrap().clone()
    }
}

fn names(l: &[Value]) -> Vec<&str> {
    l.iter().map(|t| t["name"].as_str().unwrap()).collect()
}

fn paid(n: usize, total: &str) -> Value {
    let list: Vec<Value> = (0..n).map(|i| json!({"id": format!("t{i}"), "date": "2026-05-04", "payee": "Acme Plumbing", "amount": "100.00", "pending": false, "url": format!("https://money.example/app/spending?txn=t{i}"), "account_name": "ZZSECRET CHECKING"})).collect();
    json!({"payments": list, "total": total, "count": n, "first_date": "2026-01-02"})
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvLinkTargetsShowOnlyWhatTheirPersonSees() {
    let x = setup().await;
    let plumber = x.make(&x.owner, "companies", "Acme Plumbing", "household", json!({"service_type": "Plumber"})).await;
    let doctor = x.make(&x.owner, "companies", "ZZ Private Clinic", "private", json!({"service_type": "Doctor"})).await;
    let old = x.make(&x.owner, "companies", "Acme Roofing", "household", json!({"service_type": "Roofer", "is_archived": true})).await;
    let deck = x.make(&x.owner, "projects", "Deck", "household", json!({})).await;
    x.ts.create(b(&x.stranger), "away", "companies", json!({"name": "ZZ Away Co", "service_type": "x"})).await;
    let (mine, his) = (x.peer_key(&x.owner, &["private", "household"]), x.peer_key(&x.member, &["private", "household"]));

    let l = x.targets(&mine, "type=company").await;
    assert_eq!(names(&l), ["Acme Plumbing", "ZZ Private Clinic"], "archived ones aren't offered");
    assert_eq!(l[0]["ref"], format!("cypherlog:company:{plumber}"));
    assert_eq!((&l[0]["visibility"], &l[0]["detail"], &l[1]["visibility"]), (&json!("household"), &json!("Plumber"), &json!("private")));
    assert!(l[0]["url"].as_str().unwrap().ends_with(&format!("/asset/company/{plumber}")), "{}", l[0]["url"]);
    // Names and what a picker needs, nothing else of the record.
    let mut keys: Vec<&str> = l[0].as_object().unwrap().keys().map(String::as_str).collect();
    keys.sort();
    assert_eq!(keys, ["detail", "name", "ref", "type", "url", "visibility"]);
    assert_eq!(names(&x.targets(&mine, "type=company&q=PLUMB").await), ["Acme Plumbing"]);
    assert_eq!(names(&x.targets(&mine, "type=company&q=%25").await), Vec::<&str>::new(), "a wildcard is a letter like any other");
    let p = x.targets(&mine, "type=project").await;
    assert_eq!(names(&p), ["Deck"]);
    assert!(p[0]["url"].as_str().unwrap().ends_with(&format!("/project/{deck}")));

    // [C10] Someone else's private business is not there, asked for by name or by ref.
    assert_eq!(names(&x.targets(&his, "type=company").await), ["Acme Plumbing"], "[C10]");
    let refs = [&plumber, &doctor, &old].map(|i| format!("cypherlog:company:{i}")).join(",");
    assert_eq!(names(&x.targets(&his, &format!("refs={refs}")).await), ["Acme Plumbing", "Acme Roofing"], "[C10] a name it already links stays readable once archived");
    assert_eq!(x.targets(&mine, &format!("refs={refs}")).await.len(), 3);
    let narrow = x.peer_key(&x.owner, &["household"]);
    assert_eq!(names(&x.targets(&narrow, "type=company").await), ["Acme Plumbing"]);

    for q in ["", "type=pet", "type=", "refs=", "refs=nonsense", &format!("refs={}", vec!["cypherlog:company:x"; 101].join(","))] {
        assert_eq!(x.ts.get(&format!("/api/v1/link-targets?{q}"), Cred::Bearer(&mine)).await.code(), 400, "{q}");
    }
    // Other kinds of record are never a target, whoever asks.
    let pet = x.make(&x.owner, "pets", "Rex", "household", json!({"pet_type": "Dog"})).await;
    assert_eq!(x.targets(&mine, &format!("refs=cypherlog:pet:{pet},fiatlife:bill:{pet}")).await.len(), 0);
    // [C10] The key opens this and nothing else, and nobody without it gets in.
    for path in ["companies", "projects", "search?q=acme", "changes", "history?ref=x"] {
        assert_eq!(x.ts.get(&format!("{P}/{path}"), Cred::Bearer(&mine)).await.code(), 403, "[C10] {path}");
    }
    assert_eq!(x.ts.get(&format!("/api/v1/cards/cypherlog:company:{plumber}"), Cred::Bearer(&mine)).await.code(), 403);
    assert_eq!(x.ts.get("/api/v1/link-targets?type=company", b(&x.owner)).await.code(), 403);
}

#[tokio::test(flavor = "multi_thread")]
async fn TestInvPaymentsUseTheViewersOwnKey() {
    let x = setup().await;
    let ts = &x.ts;
    let deck = x.make(&x.owner, "projects", "Deck", "household", json!({"budget_amount": "1000", "currency": "USD"})).await;
    let secret = x.make(&x.owner, "projects", "ZZ Surprise", "private", json!({})).await;
    let at = |i: &str| format!("{P}/payments?ref=cypherlog:project:{i}");

    // Not connected: said so, and nothing is asked.
    let r = ts.get(&at(&deck), b(&x.owner)).await;
    assert_eq!((r.code(), &r.json["status"]), (200, &json!("not_connected")), "{}", r.json);
    x.connect(&x.owner, "olives", paid(3, "300.10")).await;
    assert_eq!(ts.get(&at(&deck), b(&x.member)).await.json["status"], "not_connected", "[C10] answered with another's key");
    assert!(x.bank.lock().unwrap().asked.is_empty());
    x.connect(&x.member, "maxs", paid(1, "100.00")).await;

    let (o, m) = (ts.get(&at(&deck), b(&x.owner)).await.json, ts.get(&at(&deck), b(&x.member)).await.json);
    assert_eq!((&o["status"], &o["count"], &o["total"], &o["left"], &o["first_date"]), (&json!("ok"), &json!(3), &json!("300.10"), &json!("699.90"), &json!("2026-01-02")));
    assert_eq!((&m["count"], &m["total"], &m["left"]), (&json!(1), &json!("100.00"), &json!("900.00")), "[C10] each person's own total");
    assert_eq!(o["payments"][0], json!({"id": "t0", "date": "2026-05-04", "payee": "Acme Plumbing", "amount": "100.00", "pending": false, "url": "https://money.example/app/spending?txn=t0", "receipts": []}), "[C10] only what is shown is passed on");
    let asked = x.bank.lock().unwrap().asked.clone();
    assert_eq!(asked.iter().map(|a| a.0.as_str()).collect::<Vec<_>>(), ["olives", "maxs"]);
    assert_eq!(asked[0].1, format!("/api/v1/linked-payments?ref=cypherlog%3Aproject%3A{deck}"));

    // [C10] A record someone can't see answers as a missing one does, before FiatLife is asked.
    let missing = homebrew_server::util::new_id();
    let (hidden, none) = (ts.get(&at(&secret), b(&x.member)).await, ts.get(&at(&missing), b(&x.member)).await);
    assert_eq!((hidden.code(), &hidden.body), (404, &none.body), "[B1]");
    assert_eq!(ts.get(&at(&deck), b(&x.stranger)).await.code(), 404);
    assert_eq!(x.bank.lock().unwrap().asked.len(), 2, "[C10] asked about a record the viewer can't see");
    for bad in ["", "?ref=nonsense", &format!("?ref=cypherlog:pet:{missing}"), &format!("?ref=fiatlife:bill:{missing}")] {
        let c = ts.get(&format!("{P}/payments{bad}"), b(&x.owner)).await.code();
        assert!(c == 400 || c == 404, "{bad}: {c}");
    }
    // [C10] People only: no agent, script or app gets payments through here.
    for (kind, scopes) in [("mcp", vec!["read", "draft"]), ("api", vec!["read", "draft", "write"]), ("peer_app", vec!["read", "backlink", "peer"])] {
        let key = ts.mint(&x.owner, kind, &scopes, &["*"], &["private", "household"]).1;
        assert_eq!(ts.get(&at(&deck), Cred::Bearer(&key)).await.code(), 401, "[C10] {kind}");
    }
    // [C10] Nothing is kept: no table, search or export holds a payee.
    let kept: i64 = ts.sql(|c| {
        let tables: Vec<String> = c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").unwrap().query_map([], |r| r.get(0)).unwrap().collect::<Result<_, _>>().unwrap();
        tables.iter().map(|t| {
            let mut st = c.prepare(&format!("SELECT * FROM \"{t}\"")).unwrap();
            let n = st.column_count();
            let rows: Vec<String> = st.query_map([], |r| Ok((0..n).map(|i| format!("{:?}", r.get_ref(i).unwrap())).collect::<String>())).unwrap().filter_map(Result::ok).collect();
            rows.iter().filter(|r| r.contains("Acme Plumbing") || r.contains("300.10")).count() as i64
        }).sum()
    });
    assert_eq!(kept, 0, "[C10]");
    // A reader sees them too, with their own key.
    x.connect(&x.reader, "ritas", paid(2, "5.00")).await;
    assert_eq!(ts.get(&at(&deck), b(&x.reader)).await.json["count"], 2);
}

async fn upload(ts: &TestServer, p: &Person, bytes: &[u8]) -> String {
    let r = ts.send_bytes("POST", &format!("{P}/files"), b(p), Some(bytes), Some("application/octet-stream")).await;
    assert!(r.code() == 201 || r.code() == 200);
    r.json["sha256"].as_str().unwrap().to_string()
}

/// Receipts on payments (SCHEMA §4.2): the file is CypherLog's, and who sees it follows who FiatLife
/// shows the payment to.
#[tokio::test(flavor = "multi_thread")]
async fn TestInvReceiptsFollowTheirPayment() {
    let x = setup().await;
    let ts = &x.ts;
    let biz = x.make(&x.owner, "companies", "Acme", "household", json!({"service_type": "Plumber"})).await;
    let deck = x.make(&x.owner, "projects", "Deck", "household", json!({"budget_amount": "1000", "currency": "USD"})).await;
    let secret = x.make(&x.owner, "companies", "ZZ Clinic", "private", json!({"service_type": "Doctor"})).await;
    let (biz_ref, deck_ref) = (format!("cypherlog:company:{biz}"), format!("cypherlog:project:{deck}"));
    // Olive's bank shows three payments; Max's shows only the first, as t1 and t2 are on her own card.
    x.connect(&x.owner, "olives", paid(3, "300.00")).await;
    x.connect(&x.member, "maxs", paid(1, "100.00")).await;
    x.connect(&x.reader, "ritas", paid(1, "100.00")).await;
    let page = |r: &str| format!("{P}/payments?ref={r}");
    let all = format!("{P}/payments/receipts");
    let (shown, own) = (upload(ts, &x.owner, b"%PDF-1.4 for t0").await, upload(ts, &x.owner, b"%PDF-1.4 for t1").await);
    let body = |r: &str, pay: &str, sha: &str| json!({"ref": r, "payment_id": pay, "sha256": sha, "name": "Pipe.pdf"});

    let r = ts.post(&all, b(&x.owner), &body(&biz_ref, "t0", &shown)).await;
    assert_eq!(r.code(), 201, "{}", r.json);
    let first = id(&r.json);
    let again = ts.post(&all, b(&x.owner), &body(&biz_ref, "t0", &shown)).await;
    assert_eq!((again.code(), id(&again.json)), (200, first.clone()), "the same file twice is one receipt");
    let second = id(&ts.post(&all, b(&x.owner), &body(&biz_ref, "t1", &own)).await.json);

    // On the payment, wherever that payment is listed.
    for at in [&biz_ref, &deck_ref] {
        let v = ts.get(&page(at), b(&x.owner)).await.json;
        assert_eq!(v["payments"][0]["receipts"], json!([{"id": first, "name": "Pipe.pdf", "mime": "application/pdf", "bytes": 15, "can_remove": true}]), "{at}");
        assert_eq!((&v["payments"][1]["receipts"][0]["id"], &v["payments"][2]["receipts"], &v["other_receipts"]), (&json!(second), &json!([]), &json!([])));
    }
    // [C11] Max sees the receipt of the payment he sees, and no trace of the other.
    let v = ts.get(&page(&biz_ref), b(&x.member)).await.json;
    assert_eq!((&v["payments"][0]["receipts"][0]["id"], &v["payments"][0]["receipts"][0]["can_remove"]), (&json!(first), &json!(false)));
    assert!(!v.to_string().contains(&second) && v["other_receipts"] == json!([]), "[C11] {v}");
    let file = |i: &str, r: &str| format!("{all}/{i}?ref={r}");
    for (who, i, want) in [(&x.owner, &first, 200), (&x.owner, &second, 200), (&x.member, &first, 200), (&x.reader, &first, 200), (&x.member, &second, 404), (&x.stranger, &first, 404)] {
        assert_eq!(ts.get(&file(i, &biz_ref), b(who)).await.code(), want, "[C11]");
    }
    let (hidden, missing) = (ts.get(&file(&second, &biz_ref), b(&x.member)).await, ts.get(&file(&homebrew_server::util::new_id(), &biz_ref), b(&x.member)).await);
    assert_eq!(hidden.body, missing.body, "[B1]");
    assert_eq!(ts.get(&format!("{all}/{first}"), b(&x.member)).await.code(), 404, "[C11] without saying where it is seen");
    let f = ts.get(&file(&first, &biz_ref), b(&x.owner)).await;
    assert_eq!(&f.body[..], b"%PDF-1.4 for t0");

    // [C11] Kept on a private business, it isn't shown to others on a project the payment is also for.
    let quiet = upload(ts, &x.owner, b"%PDF-1.4 clinic").await;
    let third = id(&ts.post(&all, b(&x.owner), &body(&format!("cypherlog:company:{secret}"), "t0", &quiet)).await.json);
    assert!(!ts.get(&page(&deck_ref), b(&x.member)).await.json.to_string().contains(&third), "[C11]");
    assert_eq!(ts.get(&file(&third, &deck_ref), b(&x.member)).await.code(), 404, "[C11]");
    assert_eq!(ts.get(&page(&deck_ref), b(&x.owner)).await.json["payments"][0]["receipts"].as_array().unwrap().len(), 2);

    // Adding: a payment FiatLife shows them there, a file they uploaded, and a role that writes.
    let his = upload(ts, &x.member, b"%PDF-1.4 max").await;
    assert_eq!(ts.post(&all, b(&x.member), &body(&biz_ref, "t1", &his)).await.code(), 404, "[C11] a payment he can't see");
    assert_eq!(ts.post(&all, b(&x.member), &body(&biz_ref, "t0", &own)).await.code(), 400, "someone else's upload");
    assert_eq!(ts.post(&all, b(&x.member), &body(&format!("cypherlog:company:{secret}"), "t0", &his)).await.code(), 404);
    assert_eq!(ts.post(&all, b(&x.reader), &body(&biz_ref, "t0", &shown)).await.code(), 403);
    assert_eq!(ts.post(&all, b(&x.owner), &json!({"ref": biz_ref, "payment_id": "t0", "sha256": shown, "name": "x".repeat(300)})).await.code(), 400);
    let max = id(&ts.post(&all, b(&x.member), &body(&deck_ref, "t0", &his)).await.json);
    for (kind, scopes) in [("mcp", vec!["read", "draft"]), ("api", vec!["read", "draft", "write"]), ("peer_app", vec!["read", "backlink", "peer"])] {
        let key = ts.mint(&x.owner, kind, &scopes, &["*"], &["private", "household"]).1;
        assert_eq!(ts.get(&file(&first, &biz_ref), Cred::Bearer(&key)).await.code(), 401, "[C11] {kind}");
    }

    // Removing: who added it, or an owner of the household who can see it.
    assert_eq!(ts.delete(&file(&first, &biz_ref), b(&x.member)).await.code(), 403);
    assert_eq!(ts.delete(&file(&second, &biz_ref), b(&x.member)).await.code(), 404, "[C11]");
    assert_eq!(ts.delete(&file(&max, &deck_ref), b(&x.owner)).await.code(), 204);

    // Unlinked in FiatLife, or FiatLife gone: who added it still has it, and nobody else does.
    x.connect(&x.owner, "olives2", paid(0, "0.00")).await;
    x.connect(&x.member, "maxs2", paid(0, "0.00")).await;
    let v = ts.get(&page(&biz_ref), b(&x.owner)).await.json;
    let mut left: Vec<String> = v["other_receipts"].as_array().unwrap().iter().map(id).collect();
    left.sort();
    let mut want = vec![first.clone(), second.clone()];
    want.sort();
    assert_eq!(left, want);
    let v = ts.get(&page(&biz_ref), b(&x.member)).await.json;
    assert_eq!(v["other_receipts"], json!([]), "[C11]");
    assert_eq!(ts.get(&file(&first, &biz_ref), b(&x.member)).await.code(), 404, "[C11]");
    assert_eq!(ts.post("/api/v1/me/peer-tokens", b(&x.owner), &json!({"app": "fiatlife", "token": "gone"})).await.code(), 201);
    let v = ts.get(&page(&biz_ref), b(&x.owner)).await.json;
    assert_eq!((&v["status"], v["other_receipts"].as_array().unwrap().len()), (&json!("refused"), 2));
    assert_eq!(ts.get(&file(&first, &biz_ref), b(&x.owner)).await.code(), 200);
    assert_eq!(ts.post(&all, b(&x.owner), &body(&biz_ref, "t0", &shown)).await.code(), 409, "FiatLife can't say whether the payment is there");

    // The upload is kept while a receipt names it, and goes with the last one.
    let files = || ts.count("SELECT count(*) FROM files");
    ts.advance(2 * 86400);
    ts.enqueue("cleanup", json!({}));
    ts.run_jobs().await;
    assert_eq!(files(), 3, "receipts keep their files, and Max's went with his receipt");
    assert_eq!(ts.delete(&format!("{all}/{first}"), b(&x.owner)).await.code(), 204);
    // Deleted for good, the business takes its receipts along.
    let at = format!("{P}/companies/{biz}");
    ts.delete(&at, b(&x.owner)).await;
    assert_eq!(ts.count("SELECT count(*) FROM payment_receipts"), 2, "in the trash it keeps them");
    ts.delete(&format!("{at}?hard=true"), b(&x.owner)).await;
    assert_eq!(ts.count("SELECT count(*) FROM payment_receipts"), 1);
}

#[tokio::test(flavor = "multi_thread")]
async fn payments_when_fiatlife_is_not_itself() {
    let x = setup().await;
    let ts = &x.ts;
    let biz = x.make(&x.owner, "companies", "Acme", "household", json!({"service_type": "x"})).await;
    let euro = x.make(&x.owner, "projects", "Villa", "household", json!({"budget_amount": "1000", "currency": "EUR"})).await;
    let plain = x.make(&x.owner, "projects", "Shed", "household", json!({"budget_amount": "50"})).await;
    let at = |r: String| format!("{P}/payments?ref=cypherlog:{r}");
    x.connect(&x.owner, "olives", paid(1, "100.00")).await;
    let r = ts.get(&at(format!("company:{biz}")), b(&x.owner)).await.json;
    assert_eq!((&r["total"], &r["budget"], &r["left"]), (&json!("100.00"), &Value::Null, &Value::Null));
    // FiatLife counts dollars: against another currency nothing is left over or short.
    let r = ts.get(&at(format!("project:{euro}")), b(&x.owner)).await.json;
    assert_eq!((&r["budget"], &r["left"]), (&json!({"amount": "1000", "currency": "EUR"}), &Value::Null));
    assert_eq!(ts.get(&at(format!("project:{plain}")), b(&x.owner)).await.json["left"], "-50.00", "no currency is the household's own");

    // An address that isn't a web page's is never handed to the browser, and junk is no answer.
    let mut odd = paid(1, "100.00");
    odd["payments"][0]["url"] = json!("javascript:alert(1)");
    for (key, answer, status) in [("odd", odd, "ok"), ("junk", json!({"payments": "x"}), "unavailable"), ("money", json!({"payments": [], "total": "lots", "count": 0}), "unavailable")] {
        x.connect(&x.owner, key, answer).await;
        let r = ts.get(&at(format!("company:{biz}")), b(&x.owner)).await.json;
        assert_eq!(r["status"], status, "{key}: {r}");
        assert!(!r.to_string().contains("javascript"));
    }
    // A key FiatLife no longer takes, and a FiatLife that isn't running.
    assert_eq!(ts.post("/api/v1/me/peer-tokens", b(&x.owner), &json!({"app": "fiatlife", "token": "gone"})).await.code(), 201);
    let r = ts.get(&at(format!("company:{biz}")), b(&x.owner)).await;
    assert_eq!((r.code(), &r.json["status"], &r.json["payments"]), (200, &json!("refused"), &Value::Null));
    let down = TestServer::with_config(cypherlog::app(), |c| {
        c.peers.insert("fiatlife".into(), "http://127.0.0.1:9".into());
        c.outbound_allow = vec!["127.0.0.1".into()];
    });
    let o = down.person("olive", false);
    down.household("home", &o);
    let biz = id(&down.create(b(&o), "home", "companies", json!({"name": "Acme", "service_type": "x"})).await);
    down.post("/api/v1/me/peer-tokens", b(&o), &json!({"app": "fiatlife", "token": "k"})).await;
    assert_eq!(down.get(&at(format!("company:{biz}")), b(&o)).await.json["status"], "unavailable");
}

/// Every card opens a page the web app has (`src/AppRouter.tsx`).
#[tokio::test]
async fn cards_open_pages_that_exist() {
    let w = world();
    let made = make_all(&w.ts, b(&w.owner), "home", "household", 1).await;
    let router = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/AppRouter.tsx")).unwrap();
    let pages: Vec<Vec<&str>> = router.lines().filter_map(|l| l.split("path=\"").nth(1)?.split('"').next()).filter(|p| *p != "*").map(|p| p.split('/').collect()).collect();
    assert!(pages.len() > 10, "[B19]");
    for (t, i) in &made {
        let card = w.ts.get(&format!("/api/v1/cards/cypherlog:{t}:{i}"), b(&w.owner)).await.json;
        let url = url::Url::parse(card["url"].as_str().unwrap()).unwrap();
        let parts: Vec<&str> = url.path().split('/').collect();
        let fits = pages.iter().any(|p| p.len() == parts.len() && p.iter().zip(&parts).all(|(a, b)| a.starts_with(':') || a == b));
        assert!(fits, "{t}'s card opens {url}, which no page answers");
    }
    let path = |t: &str| format!("/{}", of(&made, t));
    let url = |t: &str| {
        let (ts, o, r) = (&w.ts, &w.owner, format!("/api/v1/cards/cypherlog:{t}:{}", of(&made, t)));
        async move { ts.get(&r, b(o)).await.json["url"].as_str().unwrap().to_string() }
    };
    assert!(url("company").await.ends_with(&format!("/asset/company{}", path("company"))));
    assert!(url("work_log").await.ends_with(&format!("/asset/company{}", path("company"))));
    assert!(url("task").await.ends_with(&format!("/project{}", path("project"))));
}
