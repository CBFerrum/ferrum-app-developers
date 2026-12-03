// A key's calls (the platform's `/api/api-calls`, API-6): what it asked, how it was answered and how long it took, and, for a
// call made while the key was recording, what it sent, which can be run again as a test: a dry run (`?dry_run=1`, nothing is
// changed) made by the person at this screen, never with the key. Only what the server returns is shown.

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { api, bootstrap, errorMessage, formatDateTime, isolate, request, t } from "@ferrum/client";
import { Badge, Button, StatePanel, TableSkeleton, toast } from "@ferrum/kit";
import { CodeBlock, Failed, Page } from "./Hub";

interface Call {
  id: string;
  at: string;
  key: string;
  operation: string;
  status: string;
  code: number | null;
  duration_ms: number | null;
  /** Only for a call made while the key was recording; never a token, a handle or a once-given value (the server's). */
  input?: unknown;
  output?: unknown;
}

interface KeyRow {
  id: string;
  name: string;
  prefix: string;
  revoked_at: string | null;
}

/** The longest a key records (hours): the platform's own limit. */
const RECORD_HOURS = 24;

export function Logs() {
  const [params, setParams] = useSearchParams();
  const key = params.get("key") ?? "";
  const status = params.get("status") ?? "";
  const admin = bootstrap()?.person?.admin ?? false;
  const choose = (change: Record<string, string>) => setParams(Object.fromEntries(Object.entries({ key, status, ...change }).filter(([, v]) => v)), { replace: true });
  const keys = useQuery({ queryKey: ["keys"], queryFn: ({ signal }) => api.get<{ keys: KeyRow[] }>("/api/auth/api_keys", undefined, signal) });
  const calls = useQuery({
    queryKey: ["api-calls", key, status],
    queryFn: ({ signal }) => api.get<{ calls: Call[] }>("/api/api-calls", { key: key || undefined, status: status || undefined, limit: 200 }, signal),
  });
  // The recording switch is the key's owner's (an administrator's, for anyone's); the platform decides, this only hides it.
  const own = (keys.data?.keys ?? []).filter((k) => !k.revoked_at);
  const may = key !== "" && (admin || own.some((k) => k.id === key));
  const record = useMutation({
    retry: false,
    mutationFn: () => api.post(`/api/auth/api_keys/${encodeURIComponent(key)}/log`, { hours: RECORD_HOURS }),
    onSuccess: () => toast(t("Recording for {hours} hours", { hours: RECORD_HOURS })),
    onError: (e) => toast(errorMessage(e), "error"),
  });
  const [ran, setRan] = useState<{ id: string; body: string; ok: boolean } | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  // Run again as a test: the logged input as a dry run, as the person at this screen (the page's own session): never the key.
  const again = async (c: Call) => {
    setRunning(c.id);
    try {
      const answer = await request<unknown>(`/api/capabilities/${encodeURIComponent(c.operation)}/invoke?dry_run=1`, { method: "POST", body: { input: c.input } });
      setRan({ id: c.id, body: JSON.stringify(answer, null, 2) ?? "", ok: true });
    } catch (e) {
      setRan({ id: c.id, body: errorMessage(e), ok: false });
    } finally {
      setRunning(null);
    }
  };
  return (
    <Page sub={t("What your keys asked, and how it was answered.")}>
      <div className="row">
        <select className="select" aria-label={t("Key")} value={key} onChange={(e) => choose({ key: e.target.value })}>
          <option value="">{t("All my keys")}</option>
          {own.map((k) => (
            <option key={k.id} value={k.id}>
              {`${k.name} ${k.prefix}`}
            </option>
          ))}
          {key !== "" && !own.some((k) => k.id === key) && <option value={key}>{key}</option>}
        </select>
        <select className="select" aria-label={t("Show")} value={status} onChange={(e) => choose({ status: e.target.value })}>
          <option value="">{t("All")}</option>
          <option value="refused">{t("Refused")}</option>
          <option value="failed">{t("Failed")}</option>
        </select>
        {may && (
          <Button size="sm" loading={record.isPending} onClick={() => record.mutate()}>
            {t("Record for 24 hours")}
          </Button>
        )}
      </div>
      {may && <p className="muted">{t("Every call of this key is recorded for 24 hours, with what it sent.")}</p>}
      {calls.isPending ? (
        <TableSkeleton columns={6} rows={4} />
      ) : calls.isError ? (
        <Failed error={calls.error} onRetry={() => void calls.refetch()} />
      ) : !calls.data.calls.length ? (
        <StatePanel kind="empty" title={t("No calls yet.")} />
      ) : (
        <div className="table-wrap card" role="region" aria-label={t("Calls")} tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("When")}</th>
                <th>{t("Operation")}</th>
                <th>{t("Status")}</th>
                <th>{t("Answer")}</th>
                <th>{t("Took")}</th>
                <th aria-label={t("Actions")} />
              </tr>
            </thead>
            <tbody>
              {calls.data.calls.map((c) => (
                <tr key={c.id}>
                  <td className="nowrap">{isolate(formatDateTime(c.at))}</td>
                  <td className="mono">{isolate(c.operation)}</td>
                  <td>
                    <Badge tone={c.status === "ok" ? "green" : c.status === "refused" ? "amber" : "red"}>{isolate(c.status)}</Badge>
                  </td>
                  <td>{c.code ?? ""}</td>
                  <td className="nowrap">{c.duration_ms === null ? "" : `${c.duration_ms} ms`}</td>
                  <td>
                    {c.input !== undefined && (
                      <>
                        <details>
                          <summary>{t("What it sent")}</summary>
                          <CodeBlock text={JSON.stringify(c.input, null, 2) ?? ""} />
                          {c.output !== undefined && <CodeBlock text={JSON.stringify(c.output, null, 2) ?? ""} />}
                        </details>
                        <Button size="sm" loading={running === c.id} onClick={() => void again(c)} aria-label={t("Run {operation} again as a test", { operation: c.operation })}>
                          {t("Run it again as a test")}
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ran && (
        <div className="stack">
          <span className="muted">{ran.ok ? t("The dry run: nothing was changed.") : t("Refused:")}</span>
          <CodeBlock text={ran.body} />
        </div>
      )}
    </Page>
  );
}
