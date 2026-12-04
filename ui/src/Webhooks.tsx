// The Webhooks page: a person's own webhooks (the platform's `/api/webhooks`, S14-1): make one and see its secret once,
// see what was sent to it and send one again, delete it. Everything is as the person: the platform decides who may do
// what (an administrator may list everyone's); a control hidden here is only a courtesy.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, api, bootstrap, errorMessage, formatDateTime, isolate, t } from "@ferrum/client";
import { Badge, Button, confirmDialog, Field, ListSkeleton, StatePanel, TableSkeleton, toast } from "@ferrum/kit";
import { CodeBlock, Failed, Page } from "./Hub";

interface Webhook {
  id: string;
  name: string;
  url: string;
  topics: string[];
  is_active: boolean;
  owner?: string | null;
  app?: string | null;
  created_at: string;
  pending: number;
  dead: number;
}

export interface Topic {
  topic: string;
  entity: string;
  label: string;
  subscribable: boolean;
}

interface Delivery {
  id: string;
  topic: string;
  status: string;
  attempts: number;
  response_code: number | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

/** At most this many topics to a webhook (the platform's own limit). */
const MAX_TOPICS = 20;
const STATUSES = ["pending", "delivered", "dead", "skipped"] as const;
const STATUS_NAMES: Record<(typeof STATUSES)[number], () => string> = {
  pending: () => t("Waiting"),
  delivered: () => t("Delivered"),
  dead: () => t("Gave up"),
  skipped: () => t("Skipped"),
};

export function Webhooks() {
  const qc = useQueryClient();
  const me = bootstrap()?.person ?? null;
  const admin = me?.admin ?? false;
  const [everyone, setEveryone] = useState(false);
  const all = admin && everyone;
  const list = useQuery({ queryKey: ["webhooks", all], queryFn: ({ signal }) => api.get<{ webhooks: Webhook[] }>("/api/webhooks", all ? { all: 1 } : undefined, signal) });
  // Who the owners are, by name, when everyone's are listed (the members' directory: only members read it, so a refusal or an
  // unknown id leaves "Someone else").
  const people = useQuery({
    queryKey: ["people"],
    queryFn: ({ signal }) => api.get<{ users: { id: string; full_name: string }[] }>("/api/users", undefined, signal),
    enabled: all,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const ownerName = (w: Webhook) => (w.app ? isolate(w.app) : w.owner === me?.id ? t("You") : (people.data?.users.find((u) => u.id === w.owner)?.full_name ?? t("Someone else")));
  const [making, setMaking] = useState(false);
  const [looking, setLooking] = useState<Webhook | null>(null);
  // The signing secret of the webhook just made: in this page's state and nowhere else (not the query cache, the address,
  // a message or the console), until the panel is closed, another webhook is made, any is deleted, or the page is left.
  const [secret, setSecret] = useState<string | null>(null);
  const remove = async (w: Webhook) => {
    if (!(await confirmDialog({ title: t("Delete {name}? Its deliveries go with it.", { name: w.name }), confirmLabel: t("Delete"), danger: true }))) return;
    try {
      await api.del(`/api/webhooks/${encodeURIComponent(w.id)}`);
      setSecret(null);
      if (looking?.id === w.id) setLooking(null);
      toast(t("Webhook deleted"));
      void qc.invalidateQueries({ queryKey: ["webhooks"] });
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  };
  const rows = list.data?.webhooks ?? [];
  return (
    <Page sub={t("Webhooks tell your own service when records you may read change.")}>
      <div className="row">
        <Button variant="primary" onClick={() => setMaking(!making)} aria-expanded={making}>
          {t("A new webhook")}
        </Button>
        {admin && (
          <label className="row">
            <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> {t("Everyone's")}
          </label>
        )}
        {admin && (
          <a href="/admin/?tab=webhooks" className="muted">
            {t("Webhooks in Administration")}
          </a>
        )}
      </div>
      {making && <NewWebhook secret={secret} setSecret={setSecret} onClose={() => { setSecret(null); setMaking(false); }} />}
      {list.isPending ? (
        <TableSkeleton columns={7} rows={3} />
      ) : list.isError ? (
        <Failed error={list.error} onRetry={() => void list.refetch()} />
      ) : !rows.length ? (
        <StatePanel kind="empty" title={t("You have no webhooks. A webhook tells your own service when records change.")} />
      ) : (
        <div className="table-wrap card" role="region" aria-label={t("Webhooks")} tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Address")}</th>
                <th>{t("Topics")}</th>
                <th>{t("On")}</th>
                <th>{t("Pending")}</th>
                <th>{t("Dead")}</th>
                <th>{t("Made")}</th>
                {all && <th>{t("Owner")}</th>}
                <th aria-label={t("Actions")} />
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}>
                  <td>{isolate(w.name)}</td>
                  <td className="mono">{isolate(w.url)}</td>
                  <td className="mono">{isolate(w.topics.length > 2 ? `${w.topics.slice(0, 2).join(" ")} +${w.topics.length - 2}` : w.topics.join(" "))}</td>
                  <td>{w.is_active ? <Badge tone="green">{t("On")}</Badge> : <Badge tone="red">{t("Off")}</Badge>}</td>
                  <td>{w.pending}</td>
                  <td>{w.dead ? <Badge tone="red">{w.dead}</Badge> : 0}</td>
                  <td className="nowrap">{isolate(formatDateTime(w.created_at))}</td>
                  {all && <td>{ownerName(w)}</td>}
                  <td className="nowrap">
                    <Button size="sm" onClick={() => setLooking(looking?.id === w.id ? null : w)} aria-expanded={looking?.id === w.id} aria-label={t("Deliveries of {name}", { name: w.name })}>
                      {t("Deliveries")}
                    </Button>{" "}
                    {!w.app && (
                      <Button size="sm" variant="danger" onClick={() => void remove(w)} aria-label={t("Delete {name}", { name: w.name })}>
                        {t("Delete")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {looking && <Deliveries webhook={looking} onClose={() => setLooking(null)} />}
    </Page>
  );
}

function NewWebhook({ secret, setSecret, onClose }: { secret: string | null; setSecret: (s: string | null) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const topics = useQuery({ queryKey: ["webhook-topics"], queryFn: ({ signal }) => api.get<{ topics: Topic[] }>("/api/webhooks/topics", undefined, signal) });
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [failed, setFailed] = useState<unknown>(null);
  const create = useMutation({
    gcTime: 0,
    retry: false,
    // The secret goes to the page's state here, and the mutation returns nothing: the cache keeps no copy. Sent once:
    // the route has no idempotency key, so a lost answer is not asked again.
    mutationFn: async () => {
      setSecret(null);
      setFailed(null);
      const r = await api.post<{ id: string; secret: string }>("/api/webhooks", { name: name.trim(), url: url.trim(), topics: picked });
      setSecret(r.secret);
    },
    onSuccess: () => {
      setName("");
      setUrl("");
      setPicked([]);
      void qc.invalidateQueries({ queryKey: ["webhooks"] });
    },
    onError: (e) => setFailed(e),
  });
  const fieldError = (f: string) => (failed instanceof ApiError ? failed.fields.find((x) => x.field === f)?.message : undefined);
  const mine = (topics.data?.topics ?? []).filter((x) => x.subscribable && `${x.topic} ${x.label}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (topic: string) => setPicked((p) => (p.includes(topic) ? p.filter((x) => x !== topic) : [...p, topic]));
  return (
    <form
      className="card hub-new-key"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <div className="card-head">
        <h2>{t("A new webhook")}</h2>
      </div>
      <div className="card-body stack">
        <div className="hub-params">
          <Field label={t("What it is for")} htmlFor="hook-name" error={fieldError("name")}>
            <input id="hook-name" className="input" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Orders to the warehouse")} />
          </Field>
          <Field label={t("Address")} htmlFor="hook-url" hint={t("https only")} error={fieldError("url")}>
            <input id="hook-url" className="input mono" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/ferrum" />
          </Field>
        </div>
        <Field label={t("Topics ({count} of {max})", { count: picked.length, max: MAX_TOPICS })} error={fieldError("topics")}>
          <div className="stack">
            <input className="input hub-search" type="search" placeholder={t("Find a topic")} aria-label={t("Find a topic")} value={q} onChange={(e) => setQ(e.target.value)} />
            {topics.isPending ? (
              <ListSkeleton />
            ) : topics.isError ? (
              <Failed error={topics.error} onRetry={() => void topics.refetch()} />
            ) : (
              <div className="hub-topics" role="group" aria-label={t("Topics")} tabIndex={0}>
                {mine.map((x) => (
                  <label key={x.topic} className="row">
                    <input type="checkbox" checked={picked.includes(x.topic)} disabled={!picked.includes(x.topic) && picked.length >= MAX_TOPICS} onChange={() => toggle(x.topic)} />
                    <span className="mono">{isolate(x.topic)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </Field>
        {failed !== null && (
          <div className="stack" role="alert">
            <span>{errorMessage(failed, false)}</span>
            <span className="muted">{t("If you did not see its secret, delete it and make it again.")}</span>
          </div>
        )}
        <div className="row">
          <Button type="submit" variant="primary" loading={create.isPending} disabled={!name.trim() || !url.trim() || !picked.length}>
            {t("Make the webhook")}
          </Button>
          <Button onClick={onClose}>{t("Close")}</Button>
        </div>
        {secret && (
          <div className="stack" role="status">
            <span>{t("Copy it now: it is not shown again.")}</span>
            <CodeBlock text={secret} />
            <div className="row">
              <Button size="sm" onClick={() => setSecret(null)}>
                {t("I have copied it")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}

function Deliveries({ webhook, onClose }: { webhook: Webhook; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState("");
  const rows = useQuery({
    queryKey: ["deliveries", webhook.id, status],
    queryFn: ({ signal }) => api.get<{ deliveries: Delivery[] }>(`/api/webhooks/${encodeURIComponent(webhook.id)}/deliveries`, { status: status || undefined, limit: 200 }, signal),
  });
  const again = async (d: Delivery) => {
    if (!(await confirmDialog({ title: t("Send delivery {id} to {url} again, with the same delivery id?", { id: d.id, url: webhook.url }), confirmLabel: t("Send again") }))) return;
    try {
      await api.post(`/api/webhooks/${encodeURIComponent(webhook.id)}/deliveries/${encodeURIComponent(d.id)}/replay`);
      toast(t("Sent again"));
      void qc.invalidateQueries({ queryKey: ["deliveries", webhook.id] });
      void qc.invalidateQueries({ queryKey: ["webhooks"] });
    } catch (e) {
      // 409: its record was erased since, or the webhook is off: the server's own words.
      toast(errorMessage(e), "error");
    }
  };
  return (
    <section className="card card-pad stack" aria-label={t("Deliveries of {name}", { name: webhook.name })}>
      <div className="row">
        <h2>{t("Deliveries of {name}", { name: webhook.name })}</h2>
        <select className="select" aria-label={t("Show")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t("All")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_NAMES[s]()}
            </option>
          ))}
        </select>
        <Button size="sm" onClick={onClose}>
          {t("Close")}
        </Button>
      </div>
      {rows.isPending ? (
        <TableSkeleton columns={6} rows={3} />
      ) : rows.isError ? (
        <Failed error={rows.error} onRetry={() => void rows.refetch()} />
      ) : !rows.data.deliveries.length ? (
        <StatePanel kind="empty" title={t("Nothing was sent to it yet.")} />
      ) : (
        <div className="table-wrap" role="region" aria-label={t("Deliveries")} tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th>{t("Topic")}</th>
                <th>{t("Status")}</th>
                <th>{t("Attempts")}</th>
                <th>{t("Answer")}</th>
                <th>{t("Last error")}</th>
                <th>{t("When")}</th>
                <th aria-label={t("Actions")} />
              </tr>
            </thead>
            <tbody>
              {rows.data.deliveries.map((d) => (
                <tr key={d.id}>
                  <td className="mono">{isolate(d.topic)}</td>
                  <td>
                    <Badge tone={d.status === "delivered" ? "green" : d.status === "dead" ? "red" : "neutral"}>{(STATUS_NAMES as Record<string, () => string>)[d.status]?.() ?? isolate(d.status)}</Badge>
                  </td>
                  <td>{d.attempts}</td>
                  <td>{d.response_code ?? ""}</td>
                  <td>{d.last_error ? isolate(d.last_error) : ""}</td>
                  <td className="nowrap">{isolate(formatDateTime(d.updated_at))}</td>
                  <td>
                    {d.status !== "pending" && (
                      <Button size="sm" onClick={() => void again(d)} aria-label={t("Send delivery {id} again", { id: d.id })}>
                        {t("Send again")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
