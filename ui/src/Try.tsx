// Trying an operation from the reference, as the signed-in person: a read as it is, a change of the workspace's records
// asked first and sent once, and an operation of a per-app document that changes something tried first as a dry run
// (`?dry_run=1`: it shows what would change and changes nothing) before it can be run for real.

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { api, errorMessage, isolate, newKey, request, t } from "@ferrum/client";
import { Button, confirmDialog, Field, ListSkeleton } from "@ferrum/kit";
import { Code, CodeBlock } from "./Hub";
import { requestPath, type Operation } from "./openapi";
import { skeleton } from "./samples";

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
export const INSIDE = new Set(["transactional_action", "query", "pure"]);

/** Queries: what a per-app document's operation of these effects does is read, whatever method it is asked with. */
const READS = new Set(["query", "pure"]);

type Kind =
  | { kind: "read" }
  | { kind: "create" | "update"; entity: string }
  | { kind: "action"; entity: string; action: string; collection?: boolean }
  // An operation of a per-app document that changes something: tried as a dry run first.
  | { kind: "capability"; effect: string }
  | { kind: "elsewhere" };

function kindOf(op: Operation): Kind {
  if (!op.path.startsWith("/api/")) return { kind: "elsewhere" };
  if (op.operationId) return READS.has(op.effect ?? "") ? { kind: "read" } : { kind: "capability", effect: op.effect ?? "" };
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

export function Try(props: { op: Operation; values: Record<string, string>; setValues: (v: Record<string, string>) => void }) {
  const k = kindOf(props.op);
  const meta = useQuery({
    queryKey: ["meta", k.kind === "action" ? k.entity : ""],
    queryFn: ({ signal }) => api.get<{ actions?: ActionMeta[] }>(`/api/meta/${encodeURIComponent(k.kind === "action" ? k.entity : "")}`, undefined, signal),
    enabled: k.kind === "action",
  });
  if (k.kind === "elsewhere") return <Elsewhere />;
  if (k.kind === "capability") return <TryForm {...props} kind={k} body={skeleton(props.op.bodySchema)} />;
  // A per-app document asks some queries with POST and a body of the input; a record's read has none.
  if (k.kind === "read") return <TryForm {...props} kind={k} body={props.op.operationId && props.op.body ? skeleton(props.op.bodySchema) : undefined} />;
  if (k.kind !== "action") return <TryForm {...props} kind={k} body={skeleton(props.op.bodySchema)} />;
  if (meta.isPending) return <ListSkeleton />;
  const action = meta.data?.actions?.find((a) => a.name === k.action);
  if (!action || action.hidden || !INSIDE.has(action.contract?.effect ?? "")) return <Elsewhere />;
  return <TryForm {...props} kind={k} action={action} body={actionBody(action)} />;
}

function TryForm({ op, values, setValues, kind, action, body: start }: { op: Operation; values: Record<string, string>; setValues: (v: Record<string, string>) => void; kind: Kind; action?: ActionMeta; body?: unknown }) {
  const change = kind.kind !== "read";
  // An operation of a per-app document that changes something is tried first as a dry run: it shows what would change and
  // changes nothing. One that reaches outside the workspace is only ever tried so (the dry run sends nothing).
  const dry = kind.kind === "capability";
  const outside = kind.kind === "capability" && !INSIDE.has(kind.effect);
  // The body lives here only, never in the browser's storage: a secret typed into it goes when the row closes.
  const [text, setText] = useState(() => (start === undefined ? "" : JSON.stringify(start, null, 2)));
  const [version, setVersion] = useState("");
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [result, setResult] = useState<{ status: string; body: string; dry: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // What the last dry run answered for: a real run is offered only for exactly that request.
  const [dried, setDried] = useState<string | null>(null);
  const { path, missing } = requestPath(op, values);
  // One request, one key: the same request sent again is answered once by the server; any change makes it another.
  const key = useMemo(() => newKey(), [op.id, path, text, version]);
  const signature = `${op.id}\n${path}\n${text}`;
  /** The body as typed; null (and said so) when it is not JSON, before anything is asked or sent. */
  const parsed = (): { value: unknown } | null => {
    setBodyError(null);
    if (start === undefined) return { value: undefined };
    try {
      return { value: JSON.parse(text) };
    } catch (err) {
      setBodyError(t("The body is not JSON: {message}", { message: err instanceof Error ? err.message : String(err) }));
      return null;
    }
  };
  const send = async (body: unknown, asDry: boolean) => {
    setBusy(true);
    try {
      const to = asDry ? `${path}${path.includes("?") ? "&" : "?"}dry_run=1` : path;
      const answer = await request<unknown>(to, { method: op.method, body, idempotencyKey: change && !asDry ? key : undefined, ifMatch: version.trim() ? Number(version) : undefined });
      const shown = answer === undefined ? "" : typeof answer === "string" ? answer : JSON.stringify(answer, null, 2);
      setResult({ status: "200", body: shown.length > 20_000 ? `${shown.slice(0, 20_000)}\n…` : shown, dry: asDry });
      setDried(asDry ? signature : null);
    } catch (err) {
      setResult({ status: "error", body: errorMessage(err), dry: asDry });
      if (asDry) setDried(null);
    } finally {
      setBusy(false);
    }
  };
  const run = async (e: FormEvent) => {
    e.preventDefault();
    const b = parsed();
    if (!b) return;
    if (dry) return send(b.value, true);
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
    await send(b.value, false);
  };
  /** The real run of what the dry run just showed: asked first, sent once with its own key. */
  const runForReal = async () => {
    const b = parsed();
    if (!b) return;
    const operation = op.operationId ?? op.path;
    const title = op.summary || operation;
    if (!(await confirmDialog({ title, message: t("This is real: it runs {operation} in this workspace, as you, as its own screen would.", { operation }), confirmLabel: t("Run it") }))) return;
    await send(b.value, false);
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
      {dry ? (
        <p className="muted">{outside ? t("It reaches outside the workspace: a dry run sends nothing, and it is not run for real from here.") : t("A dry run changes nothing: it shows what would change. Running it for real asks first.")}</p>
      ) : (
        change && <p className="muted">{t("Sending runs it for real, as you: it is not a test.")}</p>
      )}
      <div className="row">
        <Button type="submit" variant="primary" size="sm" loading={busy} disabled={missing.length > 0}>
          {dry ? t("Try it as a dry run") : t("Send")}
        </Button>
        {dry && !outside && (
          <Button size="sm" disabled={busy || dried !== signature} onClick={() => void runForReal()}>
            {t("Run it for real")}
          </Button>
        )}
        <Code>{isolate(`${op.method} ${path}`)}</Code>
      </div>
      {result && (
        <div className="stack">
          <span className="muted">{result.status !== "200" ? t("Refused:") : result.dry ? t("The dry run: nothing was changed.") : t("The answer, as you would get it:")}</span>
          <CodeBlock text={result.body} />
        </div>
      )}
    </form>
  );
}
