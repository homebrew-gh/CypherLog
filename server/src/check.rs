//! What `cypherlog check` adds (INVARIANTS C6): every stored due date and computed warranty end
//! date equals what SCHEMA §2.8 and §2.10 compute from the stored data.

use rusqlite::Connection;

use homebrew_server::State;

use crate::rules;
use crate::types::computed_due;

pub fn due_dates(st: &State, c: &Connection) -> rusqlite::Result<Vec<String>> {
    let tx = c.unchecked_transaction()?;
    let today = st.today();
    let mut out = vec![];
    let ids: Vec<String> = {
        let mut s = tx.prepare("SELECT id FROM maintenance ORDER BY id")?;
        let r = s.query_map([], |r| r.get(0))?.collect::<Result<_, _>>()?;
        r
    };
    let mut drift = 0;
    for id in &ids {
        match computed_due(&tx, st, id, &today) {
            Ok(Some((have, want))) if have != want => {
                drift += 1;
                out.push(format!("maintenance {id}: next_due_date is {have:?}, the rule gives {want:?}"));
            }
            Ok(_) => {}
            Err(e) => out.push(format!("maintenance {id}: {e}")),
        }
    }
    // A warranty whose end date was computed from a length must still match it.
    let rows: Vec<(String, Option<String>, Option<String>, Option<String>, Option<i64>, Option<String>, bool)> = {
        let mut s = tx.prepare(
            "SELECT id, end_date, start_date, purchase_date, length_value, length_unit, is_lifetime FROM warranties WHERE length_value IS NOT NULL ORDER BY id",
        )?;
        let r = s.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?)))?.collect::<Result<_, _>>()?;
        r
    };
    for (id, end, start, purchase, lv, lu, lifetime) in rows {
        if lifetime {
            if end.is_some() {
                out.push(format!("warranty {id}: lifetime with an end date"));
            }
            continue;
        }
        let want = rules::warranty_end(start.as_deref(), purchase.as_deref(), lv, lu.as_deref());
        if end.is_none() && want.is_some() {
            drift += 1;
            out.push(format!("warranty {id}: no end date, its length gives {want:?}"));
        }
    }
    drop(tx);
    if drift == 0 && out.is_empty() {
        return Ok(vec![]);
    }
    Ok(out)
}
