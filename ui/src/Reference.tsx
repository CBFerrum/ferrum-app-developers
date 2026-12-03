// The API reference: the operations of the workspace's records (`/api/openapi.json`) or of one app for one audience
// (`/api/capabilities/openapi.json?app=&audience=`: only what the person may call), each with its request in four
// languages and a way to try it as the person.

import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError, api, isolate, shell, t } from "@ferrum/client";
import { Badge, Button, ListSkeleton, StatePanel, TabPanel, Tabs } from "@ferrum/kit";
import { CodeBlock, Failed, Page } from "./Hub";
import { operations, search, type Operation, type Spec } from "./openapi";
import { LANGS, sample, sampleRequest, type Lang } from "./samples";
import { Try } from "./Try";

const LANG_NAMES: Record<Lang, string> = { curl: "curl", javascript: "JavaScript", typescript: "TypeScript", python: "Python" };

/** An operation's request in curl, JavaScript, TypeScript or Python, with the values given so far. */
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
        {op.effect && <Badge>{isolate(op.effect)}</Badge>}
        {op.deprecated && <Badge tone="amber">{t("Deprecated")}</Badge>}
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
          {op.body && <p className="muted">{op.operationId ? t("Takes a JSON body: the operation's input.") : t("Takes a JSON body: the record's fields.")}</p>}
          <Samples op={op} values={values} />
          <Try op={op} values={values} setValues={setValues} />
        </div>
      )}
    </li>
  );
}

/** Saves the document as a file, as it was read. */
function download(spec: Spec, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.openapi.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Reference() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const app = params.get("app") ?? "";
  const audience = params.get("audience") === "customer" ? "customer" : "staff";
  // The address is the choice: a link to a view of the reference keeps its search, app and audience.
  const choose = (change: Record<string, string>) => {
    const next: Record<string, string> = { q, app, audience: audience === "customer" ? "customer" : "", ...change };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)), { replace: true });
  };
  // The apps the person may use, as the launcher lists them.
  const launcher = useQuery({ queryKey: ["launcher"], queryFn: () => shell().apps() });
  const apps = useMemo(() => [...new Map((launcher.data ?? []).map((e): [string, string] => [e.app, e.title])).entries()], [launcher.data]);
  const appTitle = apps.find(([id]) => id === app)?.[1] ?? app;
  const spec = useQuery({
    queryKey: ["openapi", app, audience],
    queryFn: ({ signal }) => (app ? api.get<Spec>("/api/capabilities/openapi.json", { app, audience }, signal) : api.get<Spec>("/api/openapi.json", undefined, signal)),
  });
  const doc = spec.data;
  const ops = useMemo(() => (doc ? operations(doc) : []), [doc]);
  const found = useMemo(() => search(ops, q), [ops, q]);
  const tags = useMemo(() => [...new Set(found.map((o) => o.tag))], [found]);
  // An app that is not open to customer apps answers 404 for that audience: said so, not shown as a failure.
  const closed = spec.isError && spec.error instanceof ApiError && spec.error.status === 404 && app !== "" && audience === "customer";
  return (
    <Page>
      <div className="row">
        <select className="select" aria-label={t("App")} value={app} onChange={(e) => choose({ app: e.target.value, audience: "" })}>
          <option value="">{t("Records of the workspace")}</option>
          {apps.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
        {app && (
          <select className="select" aria-label={t("Audience")} value={audience} onChange={(e) => choose({ audience: e.target.value === "customer" ? "customer" : "" })}>
            <option value="staff">{t("Staff")}</option>
            <option value="customer">{t("Customer apps")}</option>
          </select>
        )}
        {doc && (
          <Button size="sm" onClick={() => download(doc, `${app || "records"}${app ? `-${audience}` : ""}`)}>
            {t("Download OpenAPI")}
          </Button>
        )}
      </div>
      <input
        className="input hub-search"
        type="search"
        placeholder={t("Find an operation: an entity, a path, an action")}
        aria-label={t("Find an operation")}
        value={q}
        onChange={(e) => choose({ q: e.target.value })}
      />
      {spec.isPending ? (
        <ListSkeleton />
      ) : closed ? (
        <StatePanel kind="empty" title={t("{app} is not open to customer apps here.", { app: appTitle })} />
      ) : spec.isError ? (
        <Failed error={spec.error} onRetry={() => void spec.refetch()} />
      ) : !found.length ? (
        q ? (
          <StatePanel kind="no-matches" title={t("Nothing matches")} onClear={() => choose({ q: "" })} clearLabel={t("Clear the search")} />
        ) : (
          <StatePanel kind="empty" title={app ? t("{app} has no operations for this audience here.", { app: appTitle }) : t("Nothing matches")} />
        )
      ) : (
        <>
          <p className="muted text-sm">
            {app
              ? t("{length} of {length2} operations of {app}, for what you may call.", { length: found.length, length2: ops.length, app: appTitle })
              : t("{length} of {length2} operations, for the records you may see.", { length: found.length, length2: ops.length })}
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
