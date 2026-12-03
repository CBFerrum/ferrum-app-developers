//! What the Developer Hub tells people, held by the platform it runs on, against a real PostgreSQL
//! (`FERRUM_DEVELOPERS_TEST_DATABASE_URL`, reset first): a key made on the Keys page acts as its
//! person, with their rights and no more, until revoked; and a record gives the topics the Events
//! page names (`Entity.created`, `Entity.updated`, `Entity.deleted`).

use ferrum_kernel::tenant::NewTenant;
use ferrum_kernel::{Action, Db, DbConfig, Error, HookRegistry, Kernel, KernelSettings};
use ferrum_meta::Catalog;
use serde_json::json;
use std::sync::Arc;

#[test]
fn what_the_hub_says_holds() {
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().thread_stack_size(16 << 20).build().unwrap();
    rt.block_on(async { tokio::spawn(scenario()).await.unwrap() });
}

async fn scenario() {
    let url = std::env::var("FERRUM_DEVELOPERS_TEST_DATABASE_URL").unwrap_or_else(|_| "postgres://ferrum:ferrum@localhost:5432/ferrum_developers_test".into());
    let db = Db::connect(DbConfig { url, max_connections: 5, ..Default::default() }).await.expect("connect");
    sqlx::raw_sql("drop schema if exists public cascade; create schema public;").execute(&db.pool).await.expect("reset");
    let packages = ferrum_domain::packages().expect("the shared packages");
    let mut hooks = HookRegistry::default();
    ferrum_domain::register(&mut hooks);
    ferrum_app_developers::register(&mut hooks);
    let k: Arc<Kernel> = Kernel::boot(db, Catalog::from_packages(packages).unwrap(), hooks, KernelSettings::default(), None).await.expect("boot");
    let tenant = k
        .create_tenant(NewTenant {
            slug: "dev".into(),
            name: "Dev".into(),
            admin_email: "admin@dev.test".into(),
            admin_password: "Correct-Horse-9".into(),
            admin_name: None,
            packages: vec!["core".into(), "parties".into()],
            settings: None,
        })
        .await
        .unwrap();
    let session = k.login("dev", "admin@dev.test", "Correct-Horse-9").await.unwrap();
    let admin = k.load_ctx(tenant, session.user, None, "it".into()).await.unwrap();

    // ── a key acts as its person: an administrator's reads and writes customers ──
    let (key_id, key) = k.create_api_key(&admin, admin.user, "Nightly export", None, None).await.unwrap();
    let (s, scope) = k.verify_api_key(&key).await.unwrap();
    assert_eq!((s.user, scope), (admin.user, None), "a key to the whole API, as its maker");
    let by_key = k.load_ctx(tenant, s.user, Some(s.token_version), "key".into()).await.unwrap();
    let globex = k.insert(&by_key, "Customer", json!({"customer_name": "Globex"}).as_object().cloned().unwrap()).await.unwrap();

    // ── someone with no rights on customers gets a key with none either ──
    let clerk = k.create_user(&admin, "clerk@dev.test", "Clerk", Some("Correct-Horse-9"), &[], false).await.unwrap();
    let clerk = k.load_ctx(tenant, clerk, None, "it".into()).await.unwrap();
    assert_eq!(clerk.perms.access("Customer", Action::Read), ferrum_kernel::Access::None);
    let (_, theirs) = k.create_api_key(&clerk, clerk.user, "Mine", None, None).await.unwrap();
    let (s2, _) = k.verify_api_key(&theirs).await.unwrap();
    let by_their_key = k.load_ctx(tenant, s2.user, Some(s2.token_version), "key".into()).await.unwrap();
    let id = globex["id"].as_str().unwrap().parse().unwrap();
    assert!(matches!(k.get(&by_their_key, "Customer", id, false).await, Err(Error::Forbidden(_) | Error::NotFound(_))), "no more than their rights");
    assert!(k.create_api_key(&clerk, admin.user, "Not mine", None, None).await.is_err(), "keys are made for oneself");

    // ── the key's text is kept nowhere: not in a record, an event, an audit entry, a job, a log row ──
    // (the platform keeps its SHA-256 only). Every table of the database, every column, as text.
    let secret = key.rsplit('_').next().unwrap().to_string();
    assert!(secret.len() >= 40, "the secret part of fk_<prefix>_<secret>");
    assert_eq!(tables_holding(&k, &secret).await, Vec::<String>::new(), "the key's secret is in no table");
    assert_eq!(tables_holding(&k, &key).await, Vec::<String>::new(), "the key's text is in no table");
    // A refused key's answer does not repeat what was sent either.
    let refused = k.verify_api_key(&format!("fk_wrongprefx_{secret}")).await.unwrap_err().to_string();
    assert!(!refused.contains(&secret), "an error never carries the secret: {refused}");
    // The scan notices: a row that holds the text is found, in the table that holds it.
    sqlx::raw_sql("create table scan_probe (note text)").execute(&db_pool(&k)).await.unwrap();
    sqlx::query("insert into scan_probe values ($1)").bind(format!("note: {secret}")).execute(&db_pool(&k)).await.unwrap();
    assert_eq!(tables_holding(&k, &secret).await, ["scan_probe"], "the scan finds a table that holds it");
    sqlx::raw_sql("drop table scan_probe").execute(&db_pool(&k)).await.unwrap();

    // ── revoked, it stops at once ──
    // Revoking is a person's at a screen (BD-85): the suite's person is made one the way the server makes it for a cookie.
    let at = ferrum_testkit::at_screen(&k, &admin).await;
    k.revoke_api_key(&at, key_id).await.unwrap();
    assert!(k.verify_api_key(&key).await.is_err());

    // ── a record gives the topics the Events page names ──
    k.update(&admin, "Customer", id, json!({"customer_name": "Globex Ltd"}).as_object().cloned().unwrap(), None).await.unwrap();
    k.delete(&admin, "Customer", id, None).await.unwrap();
    let mut tx = k.db.system_tx().await.unwrap();
    let topics: Vec<String> =
        sqlx::query_scalar("select topic from outbox where tenant_id = $1 and entity = 'Customer' order by id").bind(tenant).fetch_all(&mut *tx).await.unwrap();
    tx.commit().await.unwrap();
    assert_eq!(topics, ["Customer.created", "Customer.updated", "Customer.deleted"]);

    // ── the platform's topics name the record's events (the list the Events and Webhooks pages read) ──
    let listed = k.webhook_topics(&admin);
    let mut customer: Vec<(String, bool)> =
        listed.iter().filter(|t| t["entity"] == "Customer").map(|t| (t["topic"].as_str().unwrap().to_string(), t["subscribable"] == true)).collect();
    customer.sort();
    for topic in ["Customer.created", "Customer.updated", "Customer.deleted", "Customer.opened", "Customer.*"] {
        assert!(customer.contains(&(topic.to_string(), true)), "{topic} is a topic a person may subscribe to: {customer:?}");
    }
}

fn db_pool(k: &Kernel) -> sqlx::PgPool {
    k.db.pool.clone()
}

/// The tables with a row that holds `needle` anywhere in it (the row as text: every column, a JSON document's keys
/// and values included), read past the row rules as the cluster's own jobs read.
async fn tables_holding(k: &Kernel, needle: &str) -> Vec<String> {
    let mut tx = k.db.system_tx().await.unwrap();
    let tables: Vec<String> =
        sqlx::query_scalar("select table_name::text from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1")
            .fetch_all(&mut *tx)
            .await
            .unwrap();
    let mut found = Vec::new();
    for t in tables {
        // The table's name is one the database itself listed above, quoted: audited, so wrapped.
        let sql = sqlx::AssertSqlSafe(format!("select count(*) from \"{t}\" x where strpos(x::text, $1) > 0"));
        let n: i64 = sqlx::query_scalar(sql).bind(needle).fetch_one(&mut *tx).await.unwrap();
        if n > 0 {
            found.push(t);
        }
    }
    tx.commit().await.unwrap();
    found
}
