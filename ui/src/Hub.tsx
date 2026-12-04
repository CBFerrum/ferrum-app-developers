// The Developer Hub's pages: what this workspace offers someone building on it, its API reference
// from the workspace's own OpenAPI document (with a way to try what reads), the person's API keys,
// and the events webhooks and service apps hear of.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import { ApiError, api, bootstrap, errorMessage, formatDateTime, newKey, request, t, isolate } from "@ferrum/client";
import { Badge, Button, confirmDialog, Field, ListSkeleton, StatePanel, TableSkeleton, TabPanel, Tabs, toast, placed } from "@ferrum/kit";
import { operations, requestPath, search, type Operation } from "./openapi";
import { networksOf, recordsScope, scopeGrants, VERBS, type Grants } from "./keys";
import { LANGS, sample, sampleRequest, skeleton, type Lang } from "./samples";

// The hub's five pages, as the kit's tabs: the address is the tab, so a page can be linked to and reloaded.
const PAGES = [
  { id: "/", label: () => t("Overview") },
  { id: "/reference", label: () => t("API reference") },
  { id: "/events", label: () => t("Events") },
  { id: "/webhooks", label: () => t("Webhooks") },
  { id: "/keys", label: () => t("Your keys") },
];

export function Page({ sub, children }: { sub?: ReactNode; children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const tab = PAGES.find((p) => p.id !== "/" && pathname.startsWith(p.id))?.id ?? "/";
  return (
    <div className="hub">
      <header className="page-head">
        <div>
          <h1 className="page-title">{t("Developer Hub")}</h1>
          {sub && <p className="page-sub hub-sub">{sub}</p>}
        </div>
      </header>
      <Tabs id="hub" tabs={PAGES.map((p) => ({ id: p.id, label: p.label() }))} value={tab} onChange={(id) => void navigate(id)} />
      <TabPanel id="hub" tab={tab}>
        <div className="stack">{children}</div>
      </TabPanel>
    </div>
  );
}

// A failed read said why: refused (403) is not shown as an error, no connection (0) is offline.
export function Failed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const status = error instanceof ApiError ? error.status : -1;
  return <StatePanel kind={status === 403 ? "denied" : status === 0 ? "offline" : "failed"} error={error} onRetry={onRetry} />;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card card-pad stack hub-card">
      <h2>{isolate(title)}</h2>
      {children}
    </section>
  );
}

export function Code({ children }: { children: string }) {
  return <code className="mono hub-code">{isolate(children)}</code>;
}

// A sample to copy: a calm mono block, reachable by keyboard when it scrolls, with its copy button.
export function CodeBlock({ text }: { text: string }) {
  const copy = () => void navigator.clipboard?.writeText(text).then(() => toast(t("Copied")), () => toast(t("Select it and copy it"), "error"));
  return (
    <div className="hub-code-block">
      <pre className="code" tabIndex={0}>
        {isolate(text)}
      </pre>
      <Button size="sm" variant="ghost" icon="copy" className="hub-copy" onClick={copy}>
        {t("Copy")}
      </Button>
    </div>
  );
}

// The first thing to run: a read of five customers, as every operation's samples are made.
const FIRST: Operation = { id: "get /api/v1/Customer", method: "GET", path: "/api/v1/Customer", tag: "Customer", summary: "", parameters: [{ name: "limit", in: "query" }], body: false };

const LANG_NAMES: Record<Lang, string> = { curl: "curl", javascript: "JavaScript", python: "Python" };

/** An operation's request in curl, JavaScript or Python, with the values given so far. */
function Samples({ op, values }: { op: Operation; values: Record<string, string> }) {
  const id = `sample${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [lang, setLang] = useState<Lang>("curl");
  const origin = typeof location === "undefined" ? "" : location.origin;
  return (
    <div className="stack">
      <Tabs id={id} tabs={LANGS.map((l) => ({ id: l, label: LANG_NAMES[l] }))} value={lang} onChange={(l) => setLang(l as Lang)} />
      <TabPanel id={id} tab={lang}>
        <CodeBlock text={sample(sampleRequest(op, values), lang, origin)} />
      </TabPanel>
    </div>
  );
}

export function Overview() {
  const origin = typeof location === "undefined" ? "" : location.origin;
  const admin = bootstrap()?.person?.admin ?? false;
  // Whether this workspace lets AI assistants connect as agents (`agents.open`, the platform's `/api/meta`).
  const meta = useQuery({ queryKey: ["meta-index"], queryFn: ({ signal }) => api.get<MetaIndex>("/api/meta", undefined, signal) });
  return (
    <Page sub={t("Everything here is this workspace's: its API follows its records and your rights, and so does everything built on it.")}>
      <div className="hub-grid">
        <Card title={t("The REST API")}>
          <p>
            {t("Every record you may see, at")} <Code>{isolate(`${origin}/api/v1/{Entity}`)}</Code>{t(", with a key or your session. The")} <NavLink to="/reference">{t("reference")}</NavLink> {t("lists this workspace's operations; its OpenAPI document is")} <a href="/api/openapi.json">{t("/api/openapi.json")}</a>.
          </p>
          <CodeBlock text={sample(sampleRequest(FIRST, { limit: "5" }), "curl", origin)} />
        </Card>
        <Card title={t("For AI agents")}>
          {meta.isPending ? (
            <ListSkeleton />
          ) : meta.isError ? (
            <Failed error={meta.error} onRetry={() => void meta.refetch()} />
          ) : meta.data.agents?.open ? (
            <>
              <p>
                {t("The same records and actions over the Model Context Protocol, at")} <Code>{t("{origin}/mcp", { origin })}</Code>.
              </p>
              <p className="muted">{t("An agent is its own identity, not you: it signs in with its own key or the consent you give an assistant, acts with the rights you give it and never more than yours, and you can pause or revoke it.")}</p>
              <p className="muted">{t("If you may not make agents, your workspace's administrators connect them.")}</p>
              <a href="/account/agents">{t("Your agents")}</a>
            </>
          ) : (
            <p>{t("Agents are not open in this workspace yet. When they are, the Model Context Protocol is at")} <Code>{t("{origin}/mcp", { origin })}</Code>.</p>
          )}
        </Card>
        <Card title={t("Events")}>
          <p>
            {placed(t("What changed, as webhooks signed with a secret ({header}), or to an app that runs on your own servers. The {events} page lists each record's topics."), { header: <Code>X-Ferrum-Signature</Code>, events: <NavLink to="/events">{t("events")}</NavLink> })}
          </p>
          {admin && <a href="/admin/?tab=webhooks">{t("Webhooks in Administration")}</a>}
        </Card>
        <Card title={t("Apps of your own")}>
          <p>
            {placed(t("Metadata, a sandboxed WebAssembly plugin, or a service on your servers ({runtime}): the SDK and its CLI build, sign and publish them to a store."), { runtime: <Code>runtime: service</Code> })}
          </p>
          <a href="https://github.com/CBFerrum/ferrum-sdk" target="_blank" rel="noreferrer">
            ferrum-sdk
          </a>
        </Card>
        <Card title={t("Your keys")}>
          <p>{t("A key acts as you, with your rights, until it expires or you revoke it. It does not open the agents' address: an agent has its own key.")}</p>
          <NavLink to="/keys">{t("Manage your keys")}</NavLink>
        </Card>
      </div>
    </Page>
  );
}

// ── API reference ──

// ── trying an operation ──

/** An action as `/api/meta/{Entity}` describes it (crates/meta ActionDef): what the reference needs to decide. */
interface ActionMeta {
  name: string;
  label: string;
  confirm?: string;
  hidden?: boolean;
  params?: { name: string; type?: string; required?: boolean; secret?: boolean }[];
  contract?: { effect?: string };
}

// Changes the reference runs: those that change records only inside this workspace. The record screens ask no
// more than a plain confirmation of anything, so what reaches outside, may move money or removes a record (an
// action whose contract says `external_effect` or says nothing, a submit, a cancel, an amend, a delete) is not run
// from here: the record's own screen does it, with what it shows first.
const INSIDE = new Set(["transactional_action", "query", "pure"]);

type Kind = { kind: "read" } | { kind: "create" | "update"; entity: string } | { kind: "action"; entity: string; action: string; collection?: boolean } | { kind: "elsewhere" };

function kindOf(op: Operation): Kind {
  if (!op.path.startsWith("/api/")) return { kind: "elsewhere" };
  if (op.method === "GET") return { kind: "read" };
  const [, api, v1, entity, id, actions, action] = op.path.split("/");
  if (api !== "api" || v1 !== "v1" || !entity) return { kind: "elsewhere" };
  if (op.method === "POST" && id === undefined) return { kind: "create", entity };
  if (op.method === "PATCH" && id && actions === undefined) return { kind: "update", entity };
  if (op.method === "POST" && actions === "actions" && action) return { kind: "action", entity, action };
  // An operation on the type, with no record: `/api/v1/{Entity}/_actions/{action}`.
  if (op.method === "POST" && id === "_actions" && actions) return { kind: "action", entity, action: actions, collection: true };
  return { kind: "elsewhere" };
}

/** Required parameters of an action, each empty; a secret one is never filled in. */
function actionBody(a: ActionMeta): Record<string, unknown> {
  return Object.fromEntries((a.params ?? []).filter((p) => p.required && !p.secret).map((p) => [p.name, p.type === "int" ? 0 : ""]));
}

function Elsewhere() {
  return <p className="muted">{t("This one is not run from here: it may reach outside the workspace, move money or remove a record. Use the record's own screen.")}</p>;
}

function Try(props: { op: Operation; values: Record<string, string>; setValues: (v: Record<string, string>) => void }) {
  const k = kindOf(props.op);
  const meta = useQuery({
    queryKey: ["meta", k.kind === "action" ? k.entity : ""],
    queryFn: ({ signal }) => api.get<{ actions?: ActionMeta[] }>(`/api/meta/${encodeURIComponent(k.kind === "action" ? k.entity : "")}`, undefined, signal),
    enabled: k.kind === "action",
  });
  if (k.kind === "elsewhere") return <Elsewhere />;
  if (k.kind !== "action") return <TryForm {...props} kind={k} body={k.kind === "read" ? undefined : skeleton(props.op.bodySchema)} />;
  if (meta.isPending) return <ListSkeleton />;
  const action = meta.data?.actions?.find((a) => a.name === k.action);
  if (!action || action.hidden || !INSIDE.has(action.contract?.effect ?? "")) return <Elsewhere />;
  return <TryForm {...props} kind={k} action={action} body={actionBody(action)} />;
}

function TryForm({ op, values, setValues, kind, action, body: start }: { op: Operation; values: Record<string, string>; setValues: (v: Record<string, string>) => void; kind: Kind; action?: ActionMeta; body?: unknown }) {
  const change = kind.kind !== "read";
  // The body lives here only, never in the browser's storage: a secret typed into it goes when the row closes.
  const [text, setText] = useState(() => (start === undefined ? "" : JSON.stringify(start, null, 2)));
  const [version, setVersion] = useState("");
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { path, missing } = requestPath(op, values);
  // One request, one key: the same request sent again is answered once by the server; any change makes it another.
  const key = useMemo(() => newKey(), [op.id, path, text, version]);
  const run = async (e: FormEvent) => {
    e.preventDefault();
    setBodyError(null);
    let body: unknown;
    if (start !== undefined) {
      try {
        body = JSON.parse(text);
      } catch (err) {
        setBodyError(t("The body is not JSON: {message}", { message: err instanceof Error ? err.message : String(err) }));
        return;
      }
    }
    if (change) {
      const entity = "entity" in kind ? kind.entity : "";
      const real =
        kind.kind === "create"
          ? t("This is real: it makes a {entity} in this workspace, as you, as its own screen would.", { entity })
          : kind.kind === "action" && kind.collection
            ? t("This is real: it runs on {entity} in this workspace, as you, as its own screen would.", { entity })
            : t("This is real: it changes {entity} {id} in this workspace, as you, as its own screen would.", { entity, id: values.id ?? "" });
      const title = action?.label ?? (op.summary || `${op.method} ${op.path}`);
      if (!(await confirmDialog({ title, message: action?.confirm ? `${real} ${action.confirm}` : real, confirmLabel: t("Run it") }))) return;
    }
    setBusy(true);
    try {
      const answer = await request<unknown>(path, { method: op.method, body, idempotencyKey: change ? key : undefined, ifMatch: version.trim() ? Number(version) : undefined });
      const shown = answer === undefined ? "" : typeof answer === "string" ? answer : JSON.stringify(answer, null, 2);
      setResult({ status: "200", body: shown.length > 20_000 ? `${shown.slice(0, 20_000)}\n…` : shown });
    } catch (err) {
      setResult({ status: "error", body: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  const fields = op.parameters.filter((p) => p.in === "path" || p.in === "query");
  return (
    <form className="stack" onSubmit={run}>
      {(fields.length > 0 || kind.kind === "update") && (
        <div className="hub-params">
          {fields.map((p) => (
            <Field
              key={`${p.in}.${p.name}`}
              label={
                <>
                  {isolate(p.name)} <span className="faint">{isolate(p.in)}{p.required ? t(", required") : ""}</span>
                </>
              }
            >
              <input className="input" name={p.name} value={values[p.name] ?? ""} onChange={(e) => setValues({ ...values, [p.name]: e.target.value })} />
            </Field>
          ))}
          {kind.kind === "update" && (
            <Field label={t("The record's version (If-Match)")}>
              <input className="input" name="if-match" inputMode="numeric" value={version} onChange={(e) => setVersion(e.target.value)} />
            </Field>
          )}
        </div>
      )}
      {start !== undefined && (
        <Field label={t("Body (JSON)")} error={bodyError ?? undefined}>
          <textarea className="input mono" rows={8} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      {change && <p className="muted">{t("Sending runs it for real, as you: it is not a test.")}</p>}
      <div className="row">
        <Button type="submit" variant="primary" size="sm" loading={busy} disabled={missing.length > 0}>
          {t("Send")}
        </Button>
        <Code>{isolate(`${op.method} ${path}`)}</Code>
      </div>
      {result && (
        <div className="stack">
          <span className="muted">{result.status === "200" ? t("The answer, as you would get it:") : t("Refused:")}</span>
          <CodeBlock text={result.body} />
        </div>
      )}
    </form>
  );
}

function OperationRow({ op }: { op: Operation }) {
  const [open, setOpen] = useState(false);
  // What the person filled in: the request they try and the samples they copy are the same one.
  const [values, setValues] = useState<Record<string, string>>({});
  return (
    <li className="hub-op">
      <button type="button" className="hub-op-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Badge tone={op.method === "GET" ? "blue" : op.method === "DELETE" ? "red" : "green"}>{isolate(op.method)}</Badge>
        <span className="mono">{isolate(op.path)}</span>
        {op.summary && <span className="muted">{isolate(op.summary)}</span>}
      </button>
      {open && (
        <div className="hub-op-body stack">
          {op.parameters.length > 0 && (
            <div className="table-wrap" role="region" aria-label={t("Parameter")} tabIndex={0}>
            <table className="table">
              <thead>
                <tr>
                  <th>{t("Parameter")}</th>
                  <th>{t("In")}</th>
                  <th>{t("Type")}</th>
                </tr>
              </thead>
              <tbody>
                {op.parameters.map((p) => (
                  <tr key={`${p.in}.${p.name}`}>
                    <td className="mono">
                      {isolate(p.name)}
                      {p.required ? " *" : ""}
                    </td>
                    <td>{isolate(p.in)}</td>
                    <td>{p.schema?.format ?? p.schema?.type ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          {op.body && <p className="muted">{t("Takes a JSON body: the record's fields.")}</p>}
          <Samples op={op} values={values} />
          <Try op={op} values={values} setValues={setValues} />
        </div>
      )}
    </li>
  );
}

export function Reference() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const spec = useQuery({ queryKey: ["openapi"], queryFn: ({ signal }) => api.get<Parameters<typeof operations>[0]>("/api/openapi.json", undefined, signal) });
  const ops = useMemo(() => (spec.data ? operations(spec.data) : []), [spec.data]);
  const found = useMemo(() => search(ops, q), [ops, q]);
  const tags = useMemo(() => [...new Set(found.map((o) => o.tag))], [found]);
  return (
    <Page>
      <input
        className="input hub-search"
        type="search"
        placeholder={t("Find an operation: an entity, a path, an action")}
        aria-label={t("Find an operation")}
        value={q}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
      />
      {spec.isPending ? (
        <ListSkeleton />
      ) : spec.isError ? (
        <Failed error={spec.error} onRetry={() => void spec.refetch()} />
      ) : !found.length ? (
        q ? <StatePanel kind="no-matches" title={t("Nothing matches")} onClear={() => setParams({}, { replace: true })} clearLabel={t("Clear the search")} /> : <StatePanel kind="empty" title={t("Nothing matches")} />
      ) : (
        <>
          <p className="muted text-sm">
            {t("{length} of {length2} operations, for the records you may see.", { length: found.length, length2: ops.length })}
          </p>
          {tags.map((tag) => (
            <section key={tag} className="stack hub-tag-section">
              <h2 className="hub-tag">{isolate(tag)}</h2>
              <ul className="hub-ops">
                {found
                  .filter((o) => o.tag === tag)
                  .map((o) => (
                    <OperationRow key={o.id} op={o} />
                  ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </Page>
  );
}

// ── events ──

interface MetaIndex {
  entities: EntityMeta[];
  agents?: { open?: boolean };
}

interface EntityMeta {
  name: string;
  label: string;
  kind: string;
  submittable?: boolean;
}

/** A topic as the platform lists it (`GET /api/webhooks/topics`): a record's events, `Entity.*`, and the events packages give. */
interface TopicRow {
  topic: string;
  entity: string;
  label: string;
  subscribable: boolean;
}

export function Events() {
  const topics = useQuery({ queryKey: ["webhook-topics"], queryFn: ({ signal }) => api.get<{ topics: TopicRow[] }>("/api/webhooks/topics", undefined, signal) });
  const [q, setQ] = useState("");
  const [sampleOf, setSampleOf] = useState<string | null>(null);
  const rows = (topics.data?.topics ?? []).filter((x) => `${x.topic} ${x.label}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Page>
      <p className="muted">
        {t("A webhook or a service app names the topics it hears of:")} <span className="mono">{t("Entity.event")}</span>, {placed(t("{p1} or {p2}. A webhook's delivery carries the record; a service app's names it, and the app reads it with its key."), { p1: <span className="mono">{t("Entity.*")}</span>, p2: <span className="mono">*</span> })}
      </p>
      <CodeBlock text={`{"entity": "Customer", "id": "…", "event": "created", "actor": "…", "doc": {…}}`} />
      <input className="input hub-search" type="search" placeholder={t("Find a topic")} aria-label={t("Find a topic")} value={q} onChange={(e) => setQ(e.target.value)} />
      {topics.isPending ? (
        <TableSkeleton columns={3} />
      ) : topics.isError ? (
        <Failed error={topics.error} onRetry={() => void topics.refetch()} />
      ) : !rows.length ? (
        <StatePanel kind="no-matches" title={t("Nothing matches")} onClear={() => setQ("")} clearLabel={t("Clear the search")} />
      ) : (
        <div className="table-wrap card" role="region" aria-label={t("Events")} tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("Topics")}</th>
                <th>{t("What")}</th>
                <th>{t("Who hears it")}</th>
                <th aria-label={t("Sample")} />
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => (
                <tr key={x.topic}>
                  <td className="mono">{isolate(x.topic)}</td>
                  <td>{isolate(x.label)}</td>
                  <td>{x.subscribable ? t("can be subscribed to") : t("told to apps and automations")}</td>
                  <td>
                    {x.subscribable && (
                      <Button size="sm" onClick={() => setSampleOf(sampleOf === x.topic ? null : x.topic)} aria-expanded={sampleOf === x.topic} aria-label={t("Sample of {topic}", { topic: x.topic })}>
                        {t("Sample")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sampleOf && <Sample topic={sampleOf} />}
    </Page>
  );
}

/** What a delivery of `topic` looks like, from the newest records of its kind the person may read. */
function Sample({ topic }: { topic: string }) {
  const sample = useQuery({ queryKey: ["webhook-sample", topic], queryFn: ({ signal }) => api.get<{ samples: unknown[] }>("/api/webhooks/sample", { topic }, signal) });
  return (
    <section className="card card-pad stack" aria-label={t("Sample of {topic}", { topic })}>
      <h2 className="mono">{isolate(topic)}</h2>
      {sample.isPending ? (
        <ListSkeleton />
      ) : sample.isError ? (
        <Failed error={sample.error} onRetry={() => void sample.refetch()} />
      ) : !sample.data.samples.length ? (
        <p className="muted">{t("No record of this kind you may read yet.")}</p>
      ) : (
        <CodeBlock text={JSON.stringify(sample.data.samples, null, 2)} />
      )}
    </section>
  );
}

// ── keys ──

interface Key {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  scope: string | null;
  networks?: string[];
}

/** What a key reaches, in words, for the list: a records key names its types and verbs. */
function Reach({ k }: { k: Key }) {
  const { word, grants } = scopeGrants(k.scope);
  return (
    <>
      {word && <Badge>{isolate(word)}</Badge>}
      {grants && (
        <span className="muted text-sm">
          {t("Only")} {grants.map(([entity, verbs]) => `${entity} (${verbs.join(", ")})`).join("; ")}
        </span>
      )}
      {!!k.networks?.length && (
        <span className="muted text-sm">
          {t("From")} <span className="mono">{isolate(k.networks.join(", "))}</span>
        </span>
      )}
    </>
  );
}

export function Keys() {
  const qc = useQueryClient();
  const keys = useQuery({ queryKey: ["keys"], queryFn: ({ signal }) => api.get<{ keys: Key[] }>("/api/auth/api_keys", undefined, signal) });
  const [name, setName] = useState("");
  const [days, setDays] = useState("90");
  const [networks, setNetworks] = useState("");
  // Some records only: the type and what the key may do to it. Empty (and off): the whole API, as its owner.
  const [narrow, setNarrow] = useState(false);
  const [grants, setGrants] = useState<Grants>({});
  // The key just made: in this page's state and nowhere else (not the query cache, the address, a toast or the
  // browser's storage), until it is dismissed, another is made or revoked, or the page is left.
  const [made, setMade] = useState<string | null>(null);
  const meta = useQuery({ queryKey: ["meta-index"], queryFn: ({ signal }) => api.get<{ entities: EntityMeta[] }>("/api/meta", undefined, signal), enabled: narrow });
  const scope = narrow ? recordsScope(grants) : null;
  const create = useMutation({
    gcTime: 0,
    // The answer's key goes to the page's state here, so the mutation's own result (which the cache keeps) holds none.
    mutationFn: async () => {
      setMade(null);
      const r = await api.post<{ key: string }>("/api/auth/api_keys", {
        name: name.trim(),
        expires_at: days ? new Date(Date.now() + Number(days) * 86_400_000).toISOString() : null,
        ...(scope ? { scope } : {}),
        ...(networksOf(networks).length ? { networks: networksOf(networks) } : {}),
      });
      setMade(r.key);
    },
    onSuccess: () => {
      setName("");
      void qc.invalidateQueries({ queryKey: ["keys"] });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const revoke = async (k: Key) => {
    if (!(await confirmDialog({ title: t("Revoke {name}?", { name: k.name }), message: t("Whatever uses it stops working at once."), confirmLabel: t("Revoke"), danger: true }))) return;
    try {
      await api.del(`/api/auth/api_keys/${k.id}`);
      // A key just made and shown goes from the page too once anything is revoked.
      setMade(null);
      toast(t("Key revoked"));
      void qc.invalidateQueries({ queryKey: ["keys"] });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };
  const live = (keys.data?.keys ?? []).filter((k) => !k.revoked_at);
  // An expired key stays listed (revoking it is still allowed) but says it no longer works.
  const expired = (k: Key) => !!k.expires_at && Date.parse(k.expires_at) <= Date.now();
  const types = (meta.data?.entities ?? []).filter((e) => e.kind !== "child");
  const toggle = (entity: string, verb: string) =>
    setGrants((g) => ({ ...g, [entity]: (g[entity] ?? []).includes(verb) ? (g[entity] ?? []).filter((v) => v !== verb) : [...(g[entity] ?? []), verb] }));
  return (
    <Page>
      <form
        className="card hub-new-key"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <div className="card-head">
          <h2>{t("A new key")}</h2>
        </div>
        <div className="card-body stack">
          <div className="hub-params">
            <Field label={t("What it is for")} htmlFor="key-name">
              <input id="key-name" className="input" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Nightly export")} />
            </Field>
            <Field label={t("Expires after")} htmlFor="key-expires">
              <select id="key-expires" className="select" value={days} onChange={(e) => setDays(e.target.value)}>
                <option value="30">{t("30 days")}</option>
                <option value="90">{t("90 days")}</option>
                <option value="365">{t("a year")}</option>
                <option value="">{t("never")}</option>
              </select>
            </Field>
            <Field label={t("Works only from these networks (none: from anywhere)")} htmlFor="key-networks">
              <input id="key-networks" className="input mono" value={networks} onChange={(e) => setNetworks(e.target.value)} placeholder="10.0.0.0/8, 2001:db8::/32" />
            </Field>
          </div>
          <label className="row">
            <input type="checkbox" checked={narrow} onChange={(e) => setNarrow(e.target.checked)} /> {t("Only some records, and only some things done to them")}
          </label>
          {narrow && (
            <fieldset className="stack hub-grants">
              <legend className="muted">{t("It never reaches more than you do: what you may not do stays refused.")}</legend>
              {meta.isPending ? (
                <ListSkeleton />
              ) : meta.isError ? (
                <Failed error={meta.error} onRetry={() => void meta.refetch()} />
              ) : (
                <div className="table-wrap" role="region" aria-label={t("What the key may do")} tabIndex={0}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{t("Record type")}</th>
                        {VERBS.map((v) => (
                          <th key={v}>{isolate(v)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {types.map((e) => (
                        <tr key={e.name}>
                          <td>{isolate(e.label)}</td>
                          {VERBS.map((v) => (
                            <td key={v}>
                              <input type="checkbox" aria-label={`${e.label}: ${v}`} checked={(grants[e.name] ?? []).includes(v)} onChange={() => toggle(e.name, v)} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </fieldset>
          )}
          <div className="row">
            <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim() || (narrow && !scope)}>
              {t("Make the key")}
            </Button>
          </div>
          {made && (
            <div className="stack" role="status">
              <span>{t("Copy it now: it is not shown again.")}</span>
              <CodeBlock text={made} />
              <div className="row">
                <Button size="sm" onClick={() => setMade(null)}>
                  {t("I have copied it")}
                </Button>
              </div>
            </div>
          )}
        </div>
      </form>
      {keys.isPending ? (
        <TableSkeleton columns={5} rows={3} />
      ) : keys.isError ? (
        <Failed error={keys.error} onRetry={() => void keys.refetch()} />
      ) : !live.length ? (
        <StatePanel kind="empty" title={t("No keys yet")} />
      ) : (
        <div className="table-wrap card" role="region" aria-label={t("Your keys")} tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th>{t("Key")}</th>
              <th>{t("Made")}</th>
              <th>{t("Last used")}</th>
              <th>{t("Expires")}</th>
              <th aria-label={t("Revoke")} />
            </tr>
          </thead>
          <tbody>
            {live.map((k) => (
              <tr key={k.id}>
                <td>
                  {isolate(k.name)} <span className="mono muted">{isolate(k.prefix)}</span> {expired(k) && <Badge tone="red">{t("Expired")}</Badge>}
                  <div className="row">
                    <Reach k={k} />
                  </div>
                </td>
                <td className="nowrap">{isolate(formatDateTime(k.created_at))}</td>
                <td className="nowrap">{k.last_used_at ? formatDateTime(k.last_used_at) : t("never")}</td>
                <td className="nowrap">{k.expires_at ? formatDateTime(k.expires_at) : t("never")}</td>
                <td>
                  <Button size="sm" variant="danger" onClick={() => void revoke(k)} aria-label={t("Revoke {name}", { name: k.name })}>
                    {t("Revoke")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </Page>
  );
}
