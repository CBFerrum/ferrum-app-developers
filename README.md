<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
  <img alt="Ferrum Developer Hub: the API, events and keys of your workspace" src="docs/assets/banner-light.svg" width="100%">
</picture>

<br>

[![Version](https://img.shields.io/badge/version-0.7.0-0f766e?style=flat-square)](CHANGELOG.md)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-blue?style=flat-square)](LICENSE)
[![Ferrum platform](https://img.shields.io/badge/runs%20on-Ferrum-2f5bea?style=flat-square)](https://github.com/CBFerrum/Ferrum)
![Rust](https://img.shields.io/badge/Rust-server-b7410e?style=flat-square&logo=rust)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-data-336791?style=flat-square&logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-0ea5e9?style=flat-square&logo=react&logoColor=white)
![Tests](https://img.shields.io/badge/tests-3%20Rust%20%2B%2022%20UI-16a34a?style=flat-square)

### Start building on your Ferrum workspace: its API reference, its events and your keys, in one place.

The Developer Hub is where someone who writes code against a workspace begins. It reads the workspace's own API description, so it lists the records you may see and the way to reach them, and it lets you make and revoke the keys your programs sign in with. It replaces a hand-kept API page and a thread of "how do I get a key" messages.

[💡 Why](#-why-developer-hub) · [📸 Screenshots](#-screenshots) · [✨ Features](#-features) · [📊 Compare](#-how-it-compares) · [📍 Roadmap](#-roadmap) · [🚀 Install](#-install) · [🔧 Develop](#-develop)

</div>

## 💡 Why Developer Hub

- 📖 **The reference is your workspace's.** It is read from the workspace's own OpenAPI document, built from its metadata, so a record type you added in Studio is in it at once.
- 🔒 **It shows what you may see.** The hub has no records and reads everything as you. A person without rights on a record type does not see its operations.
- 🔑 **A key is you, in a script.** A key acts with its maker's rights and no more, until it expires or is revoked; it can be narrowed to the networks it works from and the records and things it may do. It is shown once, in the page only.
- 💻 **Code to copy.** Every operation in curl, JavaScript, TypeScript (typed from the operation's schemas) and Python, with the values you filled in and the headers the API wants.
- 🧪 **Try it without leaving the page.** Fill the parameters, press Send, and see the answer as you would get it. A change is asked first and runs for real, as you, as the record's own screen would run it.
- 📣 **Events are listed.** Each record type's topics are on one page, with what a delivery carries, so a webhook or a service app can name them.
- 🤖 **AI agents are first-class.** Where the workspace has opened agents, the overview points to the Model Context Protocol endpoint and says what an agent is: its own identity, with its own key or the consent you give an assistant, acting with the rights you give it and never more than yours; where they are not open it says so.
- 🧩 **Open source, AGPL, no records of its own.** Nothing here can drift from the platform: it only reads the platform's APIs.

## 🎯 At a glance

| | |
|---|---|
| 📦 Version | `0.7.0` |
| 🧱 Kind | Own interface at `/developers/`, embedded in a crate that has no packages, hooks, reports or upkeep |
| 🗃️ What it adds | No entities, no roles, no reports, no print formats, no menus of records, no upkeep |
| 🔗 Depends on | Ferrum `>=0.4.0, <0.5` |
| 🤝 Works with | Every app: it documents whatever records the workspace has |
| 🌍 Languages | English, Arabic and Hindi (translated by a model, to be reviewed by native speakers) |
| 🧪 Tests | 3 Rust tests (one against a real PostgreSQL), 67 interface tests (52 mount the real route table) |
| 📄 Licence | AGPL-3.0-only |

## 📸 Screenshots

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/developers-home-dark.webp">
  <img alt="Developer Hub home" src="docs/assets/screens/developers-home-light.webp" width="100%">
</picture>

<p align="center"><b>🏠 Developer Hub home</b><br><sub>Find the API reference, the event catalogue and your keys in one place.</sub></p>

<table>
<tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/developers-api-reference-dark.webp"><img alt="API reference" src="docs/assets/screens/developers-api-reference-light.webp"></picture>
<p><b>📖 API reference</b><br><sub>Search the operations of your workspace, open one, and try a read as yourself.</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/developers-events-dark.webp"><img alt="Events" src="docs/assets/screens/developers-events-light.webp"></picture>
<p><b>📣 Events</b><br><sub>See the events the platform publishes, to react to them in other systems.</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/developers-keys-dark.webp"><img alt="Your keys" src="docs/assets/screens/developers-keys-light.webp"></picture>
<p><b>🔑 Your keys</b><br><sub>Create a key with an expiry, copy it once, and revoke it when you are done.</sub></p>
</td>
<td width="50%" valign="top"></td>
</tr>
</table>

<p align="center">
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/screens/developers-home-phone-dark.webp"><img alt="Developer Hub home on a phone" src="docs/assets/screens/developers-home-phone-light.webp" width="260"></picture>
</p>

<p align="center"><b>📱 On a phone</b><br><sub>The same home page on a narrow screen.</sub></p>

## ✨ Features

### 🏠 Overview

Seven tabs run along the top (Overview, API reference, Events, Webhooks, Calls, Sandbox, Your keys). The address is the tab, so a page can be linked to and reloaded.

- **The REST API.** Every record you may see is at `{origin}/api/v1/{Entity}`, with a key or your session. A `curl` sample with your workspace's own address in it has a Copy button.
- **For AI agents.** Read from the platform's `agents.open`: when agents are open, the same records and actions are on the Model Context Protocol at `{origin}/mcp`, and the card says an agent is its own identity (its own key, or the consent you give an assistant), narrowed to the rights you give it and never more than yours, and that you can pause or revoke it; when they are not, it says so. The Keys page says a person's own key does not open that address.
- **Events.** What changed, as webhooks signed with a secret (`X-Ferrum-Signature`), or sent to an app that runs on your own servers. The Webhooks tab is where you make and watch your own; an administrator also sees a link to Webhooks in Administration.
- **Apps of your own.** A metadata app, a sandboxed WebAssembly plugin, or a service on your servers (`runtime: service`). The SDK, `ferrum-sdk`, and its CLI build, sign and publish them to a store.
- **Your keys.** A pointer to the keys page, with a reminder that a key acts as you.

### 📖 API reference

- **Read from your workspace.** It loads `/api/openapi.json`, which is built from the workspace's metadata, so it lists the records the signed-in person may see.
- **Per app and audience.** Pick an app (the ones the launcher lists) and an audience (staff or customer apps) to read `GET /api/capabilities/openapi.json?app=&audience=` instead: only the operations the person may call, each with its effect and a deprecated mark. An app that is not open to customer apps says so. Download OpenAPI saves the document that is showing; the Overview names `openapi-typescript` for making types from it.
- **Grouped and sorted.** Operations are grouped by record type (tag) and sorted by tag, path and method. A badge shows the method: blue for GET, red for DELETE, green for the others.
- **Search.** Type words such as an entity, a path or an action. An operation matches when its tag, path, summary or method holds every word. The search is kept in the address (`?q=`), so a result can be shared. A line says "N of M operations".
- **Parameters.** Each operation opens to a table of its parameters, the path's own (a record's `id`) and the operation's: name (a `*` marks a required one), where it goes (path or query) and type. An operation that takes a body says it takes the record's fields as JSON.
- **Code samples.** Each operation shows its request in curl, JavaScript (`fetch`), TypeScript (a typed `fetch`: the request's and the answer's types written from the operation's schemas) or Python (`requests`), chosen by a tab, with a Copy button. The sample is built from the same request the page would send: the values filled in so far, path and query encoded, the key read from the `FERRUM_KEY` environment variable (never written in), an `Idempotency-Key` on a change with the comment "send the same key again to repeat safely", `If-Match` on what changes a record, and for a body the required fields a caller writes, each a placeholder of its type (secrets left for you to type).
- **Try a read.** For GET operations, fill the path and query parameters and press Send. The request goes from your session, so you get the answer you would get. Send waits until every path parameter has a value, the request path is shown as it will go, and long answers are cut at 20,000 characters.
- **Try a change of an app as a dry run first.** In an app's document a change is tried with `?dry_run=1`: the answer shows what would change and nothing is changed. Run it for real is offered only for exactly the request that was just tried, asks first and sends it once with a new `Idempotency-Key`. An operation that reaches outside the workspace is only ever tried as a dry run (it sends nothing).
- **Try a change.** A create, an update, or an action whose contract says it changes records only inside the workspace (`transactional_action`, `query`, `pure`) can be sent from here. Its body starts as the required fields to fill (an action's required parameters; a secret one is never filled in) and an update has a field for the record's version (`If-Match`). Send asks first, naming the operation, the record, the action's own warning and that it is real, then sends it once, as you, through the same route the record screens use, with an `Idempotency-Key`: the same request sent again keeps its key, so it is done once; any change to it makes a new one. A body that is not JSON is refused before anything is asked. The body lives only in the page, never in the browser's storage.
- **Operations on a type.** An operation that has no record (`/api/v1/{Entity}/_actions/{action}`) is tried the same way: asked first, sent once with its key, to its own address.
- **What is not run from here.** A delete, a submit, a cancel, an amend, and an action that reaches outside the workspace (`external_effect`) or says nothing of what it does: the page says to use the record's own screen. The record screens ask no more than a plain confirmation, so nothing here asks for less.
- **Honest states.** Loading shows skeletons; a refusal (403) shows as denied, no connection as offline, and anything else as failed with a retry; no match offers to clear the search.

### 📣 Events

- **The platform's own list.** The page reads `GET /api/webhooks/topics`: each record you may read gives `Customer.created`, `.updated`, `.deleted`, `.opened` (a signed link to the record first acted on) and, where they apply, `.submitted`, `.cancelled` and `.transitioned`, and `Customer.*` for any of them; the events packages declare are listed apart as told to apps and automations, not for a person to subscribe to. Nothing is worked out in the browser.
- **What a delivery carries.** A sample shows the shape: entity, id, event, actor and the record. A webhook's delivery carries the record; a service app's names it, and the app reads it.
- **Samples.** Each topic you may subscribe to has a Sample: what a delivery of it looks like, from the newest records of its kind you may read (none yet says so).
- **Find a topic.** A search box filters by topic or label.
- **Held by the platform.** A test asks the platform's own list for a customer's topics and checks that `Customer.created`, `.updated`, `.deleted`, `.opened` and `Customer.*` are there, all open to subscription.

### 🪝 Webhooks

- **Your own.** The tab lists the webhooks you made (an administrator can switch to everyone's): name, address, topics, on or off, deliveries waiting and dead, when made. A webhook an app made shows no Delete here.
- **Make one.** Name, an `https` address and one to twenty topics picked from the platform's list (the twenty-first cannot be ticked). The platform checks again and answers a field's refusal under that field. It is sent once: if the answer is lost the list shows the webhook, and the page says to delete it and make it again.
- **Its secret, once.** The signing secret appears with a Copy button and "Copy it now: it is not shown again." It is held in the page's own state only (not the query cache, the address, a message or the browser's storage) and goes when the panel is closed, another webhook is made, any is deleted or the page is left.
- **Deliveries.** Open a webhook's deliveries, filter by status (waiting, delivered, gave up, skipped), see attempts, the answer code and the last error, and Send again behind a question that names the delivery and the address. The record is read again as its owner when it is sent; one that has since been erased answers with the platform's own words. A payload is never shown here.
- **Delete.** Behind a question; its deliveries go with it.

### 📜 Calls

- **A key's calls.** Pick one of your keys (an administrator may open anyone's by its address) and see its newest 200 calls: when, the operation, its status, the answer code and how long it took; filter to the refused or the failed. Only what the platform returns is shown.
- **Recording.** The key's owner (or an administrator) can have a key record every call for 24 hours with what it sent; those calls show what was sent (never a token or a one-time value, which the platform leaves out).
- **Run it again as a test.** A recorded call can be run again as a dry run: the logged input is sent by you, at this screen, with your session and never with the key, to `?dry_run=1`, so nothing changes.
- **Honest states.** Loading, no calls, and a refusal as the denied state, not an error.

### 🧪 Sandbox

- **A copy to try an integration against.** An administrator asks for one (a name, and a last day at most thirty ahead) where the operator allows any; it is copied as a job, so a new one says it is copying until it is ready. The copy holds the workspace's set-up and records without personal data, free text or files, and the page says so.
- **Listed, with its address and last day, and deleted behind a question.** Where the operator allows none the page says sandboxes are not offered; a member sees the denied state.

### 🔑 Your keys

- **Make a key.** Name it ("Nightly export"), choose when it expires (30 days, 90 days, a year, or never; 90 is the default) and press Make the key.
- **Narrow it.** Name the networks it works from (`10.0.0.0/8, 2001:db8::/32`: from anywhere else the platform refuses it), and tick "Only some records" to choose the record types and what the key may do to each (read, write, create, delete, submit, cancel, export, import). It never reaches more than its maker does; the platform checks both again.
- **Shown once.** The secret appears with a Copy button and the line "Copy it now: it is not shown again." It is held in the page's own state only: not in the query cache, the address, a message or the browser's storage, and it leaves the page when it is dismissed, when another key is made, when anything is revoked and when the page is left. A test makes a key and searches every table of the database for its text: it is in none.
- **Your list.** Each live key shows its name, its prefix, what it reaches (the types and verbs of a records key, or `dav`) and the networks it works from, when it was made, when it was last used and when it expires. A key past its expiry says Expired; it stays listed until it is revoked.
- **Revoke.** A confirmation says whatever uses the key stops working at once. Revoked keys leave the list.
- **Rights, tested.** A test shows that a key acts as its maker (an administrator's key writes customers), that a key made by a person with no rights on customers has none either, that keys are made for oneself only, and that a revoked key stops at once.

### 🌍 Language, accessibility and fit

- **Languages.** English, Arabic and Hindi are built in, with right-to-left mirroring.
- **Readable.** Tabs by keyboard, scrollable code samples that can be focused, labels on every control, and states that say what went wrong.
- **Phone friendly.** The hub works on a narrow screen.
- **The assistant.** Ferrum's assistant knows the hub has no records of its own. For a question about the API it describes the entity and answers from that, and it never shows a key's secret. It suggests "How do I create a sales invoice through the API?" and "Which events does a Sales Invoice give?".

## 🧭 How it works

```mermaid
flowchart LR
    P["Person in the browser"] --> HUB["Developer Hub at /developers/"]
    HUB -- "GET /api/openapi.json" --> API["Ferrum server"]
    HUB -- "GET /api/meta" --> API
    HUB -- "GET, POST, DELETE /api/auth/api_keys" --> API
    HUB -- "Send: a read or a change as the person" --> API
    API --> K["Kernel: permissions and row-level security"]
    K --> DB[("PostgreSQL")]
    KEY["Program with a key"] -- "/api/v1 and /mcp" --> API
```

The interface is React on Ferrum-Frontend's kit, built into `ui/dist` and embedded in the crate. The Ferrum server compiles the crate in and serves the interface at `/developers/`. The hub never holds a record: every answer comes from the platform's APIs, as the person.

## 🧱 Data model

The hub adds no entities, roles, reports or print formats. It uses three platform endpoints:

| Endpoint | Used for |
|---|---|
| `/api/openapi.json` | The operations on the reference page |
| `/api/meta` | The record types on the events page, and whether each is submittable |
| `/api/meta/{Entity}` | An action's label, warning, parameters and contract, before it is tried |
| `/api/v1/…` | What is tried, as the person |
| `/api/auth/api_keys` | Listing, making and revoking the person's keys |

A key as the hub shows it holds: id, name, prefix, when it was made, when it expires, when it was revoked, when it was last used and an optional scope.

## 🔌 Integrations

| With | How | Needs |
|---|---|---|
| The REST API | Documented and tried from the reference | A key or a session |
| MCP (Model Context Protocol) | Explained on the overview | OAuth or a key |
| Webhooks | Made, watched and replayed here (`/api/webhooks`); the workspace's own in Administration | A signed-in member; an administrator for everyone's |
| Service apps and the SDK | Described on the overview; `ferrum-sdk` builds and publishes them | The SDK |
| Every installed app | Its records appear in the reference and event lists by themselves | Nothing extra |

## 📊 How it compares

The closest products are the developer areas of platforms and API tools: Stripe's dashboard and docs, Shopify's developer tools, Postman, and the open-source Backstage portal. They differ in what they are for, so the table shows what a developer expects to find.

| Capability | Ferrum Developer Hub | Stripe | Shopify | Postman | Backstage |
|---|:-:|:-:|:-:|:-:|:-:|
| API reference for your own data model | ✅ | ➖ | ➖ | 🟡 | 🟡 |
| Reference reflects the viewer's rights | ✅ | ❌ | ❌ | ➖ | ❌ |
| New record types appear automatically | ✅ | ➖ | ➖ | 🟡 | 🟡 |
| Search the operations | ✅ | ✅ | ✅ | ✅ | ✅ |
| Try a read from the browser | ✅ | ✅ | ✅ | ✅ | ✅ |
| Try writes from the browser | ✅ | ✅ | ✅ | ✅ | ✅ |
| Code samples in many languages | ✅ | ✅ | ✅ | ✅ | 🟡 |
| Self-service API keys with expiry | ✅ | ✅ | ✅ | ➖ | ❌ |
| A key acts with its maker's rights | ✅ | ➖ | ➖ | ➖ | ➖ |
| Event catalogue | ✅ | ✅ | ✅ | ➖ | ❌ |
| Manage webhook endpoints here | ✅ | ✅ | ✅ | ❌ | ❌ |
| Delivery logs and replay | ✅ | ✅ | 🟡 | ❌ | ❌ |
| API request logs | ✅ | ✅ | 🟡 | ❌ | ❌ |
| Sandbox or test mode | ✅ | ✅ | ✅ | ➖ | ➖ |
| CLI and SDKs | 🟡 | ✅ | ✅ | ✅ | ✅ |
| Saved requests and collections | ❌ | ❌ | ❌ | ✅ | ❌ |
| Mock servers | ❌ | ❌ | ❌ | ✅ | ❌ |
| Software catalogue of services and owners | ❌ | ➖ | ➖ | 🟡 | ✅ |
| Open source and self-hosted | ✅ | ❌ | ❌ | ❌ | ✅ |
| No records of its own to keep in step | ✅ | ➖ | ➖ | ➖ | ➖ |

Notes: the platform's keys can carry a scope and the hub shows it, but the hub makes whole-API keys. Stripe and Shopify scope keys by permission, a different model, so that row is not applicable to them. Webhooks are managed in Administration, which the hub links to, hence 🟡. Backstage reads definitions registered in its catalogue and does not know your workspace's records on its own.

### 🏆 Where Developer Hub stands out

- 📖 **It is your workspace's reference.** Custom records, rights and all, with nothing to publish.
- 🔑 **Keys that are you.** One rule, the person's rights, for the reference, the keys and the agents.
- 🏠 **Self-hosted and open.** Run it where the workspace runs.

### 🚧 Where the leaders are still ahead

- 🧪 **Test mode.** A sandbox here is a copy without personal data, free text or files, for up to thirty days; Stripe and Shopify's test modes also simulate their payment providers.
- 📋 **Logs.** A key's calls keep what they sent only while it records; leaders keep more and search it.
- 💻 **Tooling.** Saved collections and mocks are Postman's ground; samples here are curl, JavaScript, TypeScript and Python (no client library yet).

> [!NOTE]
> Leader columns are from public product information as of November 2026 and may change.

## 📍 Roadmap

### ✅ Recently shipped

- [x] **0.7.0** The reference per app and audience, with a dry run before a real run, TypeScript samples and Download OpenAPI; a key's calls, recording and running a call again as a test; a sandbox page.
- [x] **0.6.0** Webhooks here: make your own (its secret shown once), see and send again its deliveries, delete it; the Events page reads the platform's own list of topics and shows a sample of each.
- [x] **0.5.1** The agents card follows what the platform says (`agents.open`) and says what an agent now is: its own identity, not you.
- [x] **0.5.0** A key can be narrowed to networks and records; operations on a type can be tried; the key's secret is held in the page only, and a test finds it in no table.
- [x] **0.4.0** Try a change from the reference: asked first, real, once.
- [x] **0.3.0** Code samples in curl, JavaScript and Python for every operation.
- [x] **0.2.1** A record can be tried by its id; the Events page names `opened` and `transitioned`; an expired key says so; one version everywhere.
- [x] **0.2.0**: Upkeep runs one workspace at a time, on whichever replica is free.
- [x] **0.1.14** Rebuilt on Ferrum-Frontend 06bd1a2: its start through `mountApp`.
- [x] **0.1.13** Rebuilt on the tuned design system: better menu icons, a lighter first page, a visible scroll cue, cleaner print.
- [x] **0.1.12** The redesigned interface: the kit's tabs, cards with headings, code samples with a Copy button, shaped loading and told-apart states.
- [x] **0.1.11** Names in Arabic and Hindi; the last English sentences translated.
- [x] **0.1.10** The assistant knows the hub.
- [x] **0.1.9** Its own words in Arabic and Hindi.
- [x] **0.1.8** Once-shown answers kept; English isolated right to left.
- [x] **0.1.0** The hub: overview, API reference with reads to try, events, and keys.

### 🔜 Next up


### 🔭 Later

- [ ] Saved requests.

## 🚀 Install

It is compiled into the Ferrum server (the `developers` feature, on by default). A workspace administrator adds it from **Apps** (`/store/`). It needs nothing installed first and creates no records. After installing, it appears in the launcher as **Developer Hub**. Anyone in the workspace can open it; what they see and what their keys can do follow their rights.

## 🔧 Develop

Build the interface with Ferrum-Frontend checked out at `../ferrum/web`:

```bash
cd ui && npm run build && npm run check && npm test
```

The Rust tests need PostgreSQL with an ordinary (non-superuser) role, so row-level security applies. The integration test resets the public schema of its database first, so give it a database of its own:

```bash
createuser ferrum --pwprompt && createdb -O ferrum ferrum_developers_test
export FERRUM_DEVELOPERS_TEST_DATABASE_URL=postgres://ferrum:ferrum@localhost:5432/ferrum_developers_test
cargo test
```

CI runs `cargo fmt -- --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test`, then for the interface `npm run check`, `npm run typecheck` and `npm test`. `ui/dist` is committed, because the crate embeds it, and must be built from `ui/` as it is.

## 📂 Project layout

```text
app.yaml      the manifest
src/          the crate: the manifest and the interface, embedded
ui/src/       routes.tsx (the route table), Hub.tsx (the pages), Webhooks.tsx (webhooks and their deliveries), keys.ts, openapi.ts (operations, search, request paths), samples.ts (code samples), locales; *.test.ts(x) and testkit.tsx (the route table mounted)
ui/dist/      the built interface, committed and embedded
tests/        hub_it.rs: what the hub says, held by the platform it runs on
build.rs      embeds ui/dist
CHANGELOG.md  what changed in each version
```

## 📜 Changelog

Every version is in [CHANGELOG.md](CHANGELOG.md).

## 🤝 Contributing

Issues and pull requests are welcome at [github.com/CBFerrum/ferrum-app-developers/issues](https://github.com/CBFerrum/ferrum-app-developers/issues).

## 📄 License

[AGPL-3.0-only](LICENSE), like the platform.

<div align="center">

<sub>Part of <a href="https://github.com/CBFerrum/Ferrum">Ferrum</a>, the open business platform · Made with 🦀 Rust and 🐘 PostgreSQL</sub>

</div>
