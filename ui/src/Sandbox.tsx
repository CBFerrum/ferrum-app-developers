// The sandbox page: a copy of the workspace to try an integration against, for at most thirty days (the platform's
// `/api/admin/sandboxes`, API-7). An administrator asks for one at a screen, where the operator allows any; the copy holds the
// workspace's set-up and records without personal data, free text or files, and runs as a job, so a new one says it is copying.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, api, errorMessage, formatDateTime, isolate, t } from "@ferrum/client";
import { Badge, Button, confirmDialog, Field, StatePanel, TableSkeleton, toast } from "@ferrum/kit";
import { Failed, Page } from "./Hub";

interface Sandbox {
  slug: string;
  address: string;
  created_at: string;
  ends_at: string;
  state: string;
}

interface SandboxList {
  /** How many live sandboxes the operator lets a workspace have (0: none). */
  allowed: number;
  sandboxes: Sandbox[];
}

/** The longest a sandbox lasts (days): the platform's own limit for a person's request. */
const MAX_DAYS = 30;

/** `days` from today as a calendar day, `YYYY-MM-DD`. */
const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function SandboxPage() {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["sandboxes"],
    queryFn: ({ signal }) => api.get<SandboxList>("/api/admin/sandboxes", undefined, signal),
    // A copy runs as a job: ask again while one is still copying.
    refetchInterval: (q) => (q.state.data?.sandboxes.some((s) => s.state === "copying") ? 5000 : false),
  });
  const [name, setName] = useState("");
  const [until, setUntil] = useState(() => inDays(7));
  const [failed, setFailed] = useState<unknown>(null);
  const create = useMutation({
    retry: false,
    mutationFn: async () => {
      setFailed(null);
      await api.post("/api/admin/sandboxes", { as: name.trim().toLowerCase(), until });
    },
    onSuccess: () => {
      setName("");
      toast(t("The copy has started."));
      void qc.invalidateQueries({ queryKey: ["sandboxes"] });
    },
    onError: (e) => setFailed(e),
  });
  const remove = async (s: Sandbox) => {
    if (!(await confirmDialog({ title: t("Delete the sandbox {name}? Everything in it goes.", { name: s.slug }), confirmLabel: t("Delete"), danger: true }))) return;
    try {
      await api.del(`/api/admin/sandboxes/${encodeURIComponent(s.slug)}`);
      toast(t("Sandbox deleted"));
      void qc.invalidateQueries({ queryKey: ["sandboxes"] });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };
  const fieldError = (f: string) => (failed instanceof ApiError ? failed.fields.find((x) => x.field === f)?.message : undefined);
  // Where the operator allows none, the platform answers 404 (or says 0): the page says so.
  const off = (list.isError && list.error instanceof ApiError && list.error.status === 404) || (list.data !== undefined && list.data.allowed === 0);
  return (
    <Page sub={t("A copy of this workspace to try an integration against.")}>
      {list.isPending ? (
        <TableSkeleton columns={4} rows={2} />
      ) : off ? (
        <StatePanel kind="empty" title={t("Sandboxes are not offered on this installation.")} />
      ) : list.isError ? (
        <Failed error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <>
          <form
            className="card hub-new-key"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <div className="card-head">
              <h2>{t("A new sandbox")}</h2>
            </div>
            <div className="card-body stack">
              <p className="muted">{t("The copy holds your workspace's set-up and records without personal data, free text or files.")}</p>
              <div className="hub-params">
                <Field label={t("Its name")} htmlFor="sandbox-name" hint={t("Lower-case letters, digits and hyphens")} error={fieldError("as")}>
                  <input id="sandbox-name" className="input mono" required pattern="[a-z0-9\-]+" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="trial" />
                </Field>
                <Field label={t("Until")} htmlFor="sandbox-until" hint={t("At most {days} days ahead", { days: MAX_DAYS })} error={fieldError("until")}>
                  <input id="sandbox-until" className="input" type="date" required min={inDays(1)} max={inDays(MAX_DAYS)} value={until} onChange={(e) => setUntil(e.target.value)} />
                </Field>
              </div>
              {failed !== null && !fieldError("as") && !fieldError("until") && <p role="alert">{errorMessage(failed, false)}</p>}
              {list.data.sandboxes.length >= list.data.allowed && <p className="muted">{t("This workspace has all the sandboxes it may have: delete one to make another.")}</p>}
              <div className="row">
                <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim() || list.data.sandboxes.length >= list.data.allowed}>
                  {t("Make the sandbox")}
                </Button>
              </div>
            </div>
          </form>
          {!list.data.sandboxes.length ? (
            <StatePanel kind="empty" title={t("You have no sandboxes.")} />
          ) : (
            <div className="table-wrap card" role="region" aria-label={t("Sandboxes")} tabIndex={0}>
              <table className="table">
                <thead>
                  <tr>
                    <th>{t("Name")}</th>
                    <th>{t("Address")}</th>
                    <th>{t("Ends")}</th>
                    <th>{t("Status")}</th>
                    <th aria-label={t("Actions")} />
                  </tr>
                </thead>
                <tbody>
                  {list.data.sandboxes.map((s) => (
                    <tr key={s.slug}>
                      <td>{isolate(s.slug)}</td>
                      <td className="mono">
                        <a href={/^https?:\/\//.test(s.address) ? s.address : `https://${s.address}`} target="_blank" rel="noreferrer">
                          {isolate(s.address)}
                        </a>
                      </td>
                      <td className="nowrap">{isolate(formatDateTime(s.ends_at))}</td>
                      <td>{s.state === "copying" ? <Badge tone="amber">{t("Copying")}</Badge> : <Badge tone="green">{t("Ready")}</Badge>}</td>
                      <td>
                        <Button size="sm" variant="danger" onClick={() => void remove(s)} aria-label={t("Delete {name}", { name: s.slug })}>
                          {t("Delete")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </Page>
  );
}
