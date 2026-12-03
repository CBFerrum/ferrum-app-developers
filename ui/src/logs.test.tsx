// @vitest-environment jsdom
// A key's calls (`/api/api-calls`) mounted from the real route table with the platform's answers stubbed: the list and its
// filter, the recording switch only where it is the person's to turn, and a recorded call run again as a test, which is a
// dry run made as the person (their session, never the key).

import { act } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { answers, asked, button, click, open } from "./testkit";

const key = (id: string, name: string) => ({ id, name, prefix: "fk_abc_…", created_at: new Date().toISOString(), expires_at: null, revoked_at: null, last_used_at: null, scope: null, networks: [] });
const call = (id: string, extra: Record<string, unknown> = {}) => ({ id, at: new Date().toISOString(), key: "k1", operation: "crm.lead.create", status: "ok", code: 200, duration_ms: 41, ...extra });
const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const select = async (el: Element | null, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el!.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => void (await new Promise((r) => setTimeout(r, 30))));
};

beforeEach(() => {
  answers["/api/auth/api_keys"] = { keys: [key("k1", "Nightly export")] };
  answers["/api/api-calls"] = { calls: [call("c1"), call("c2", { status: "refused", code: 403, operation: "crm.lead.delete", duration_ms: 3 })] };
});

describe("a key's calls", () => {
  it("lists a key's calls", async () => {
    const { host, close } = await open("/logs?key=k1");
    expect(asked.some((a) => a.path === "/api/api-calls?key=k1&limit=200")).toBe(true);
    const rows = [...host.querySelectorAll("tbody tr")].map((r) => r.textContent ?? "");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("crm.lead.create");
    expect(rows[0]).toContain("200");
    expect(rows[0]).toContain("41 ms");
    expect(rows[1]).toContain("refused");
    await select(host.querySelector('select[aria-label="Show"]'), "refused");
    expect(asked.some((a) => a.path === "/api/api-calls?key=k1&status=refused&limit=200")).toBe(true);
    await close();
  });

  it("the keys page links each key to its calls", async () => {
    const { host, close } = await open("/keys");
    expect(host.querySelector('a[aria-label="Calls of Nightly export"]')?.getAttribute("href")).toBe("/logs?key=k1");
    await close();
  });

  it("the recording switch is the owner's", async () => {
    answers["/api/auth/api_keys/k1/log"] = () => new Response(null, { status: 204 });
    let o = await open("/logs?key=k1");
    await click(button(o.host, "Record for 24 hours"));
    const sent = asked.filter((a) => a.method === "POST" && a.path === "/api/auth/api_keys/k1/log");
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0].body ?? "null")).toEqual({ hours: 24 });
    expect(o.host.textContent).toContain("recorded for 24 hours");
    await o.close();
    // Someone else's key: a member sees no switch, and the platform's refusal is the denied state, not an error.
    answers["/api/api-calls"] = () => json(403, { error: "forbidden", message: "not your key" });
    o = await open("/logs?key=someone-elses");
    expect(button(o.host, "Record for 24 hours")).toBeUndefined();
    expect(o.host.querySelector('[data-state-kind="denied"]')).toBeTruthy();
    expect(o.host.querySelector('[data-state-kind="failed"]')).toBeNull();
    await o.close();
  });

  it("run again is a dry run as the person", async () => {
    answers["/api/api-calls"] = { calls: [call("c1", { input: { name: "Ana" }, output: { id: "l1" } }), call("c2")] };
    answers["/api/capabilities/crm.lead.create/invoke"] = () => ({ dry_run: true, changes: [{ entity: "Lead", op: "insert" }] });
    const { host, close } = await open("/logs?key=k1");
    // Only the recorded call can be run again.
    expect(host.querySelectorAll('button[aria-label^="Run crm.lead.create again"]')).toHaveLength(1);
    await click(host.querySelector('button[aria-label^="Run crm.lead.create again"]'));
    const sent = asked.filter((a) => a.method === "POST");
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe("/api/capabilities/crm.lead.create/invoke?dry_run=1");
    expect(JSON.parse(sent[0].body ?? "null")).toEqual({ input: { name: "Ana" } });
    expect(sent[0].headers.authorization).toBeUndefined();
    expect(sent[0].headers["idempotency-key"]).toBeUndefined();
    expect(host.textContent).toContain("nothing was changed");
    await close();
  });

  it("no calls says so", async () => {
    answers["/api/api-calls"] = { calls: [] };
    const { host, close } = await open("/logs");
    expect(host.textContent).toContain("No calls yet.");
    await close();
  });
});
