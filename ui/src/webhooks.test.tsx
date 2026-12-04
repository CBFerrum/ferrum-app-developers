// @vitest-environment jsdom
// The Webhooks page and the Events page, mounted from the real route table with the platform's answers stubbed as the
// running server gives them (`/api/webhooks…`, S14-1): a person's own webhooks, the secret shown once, deliveries and
// sending one again, and the platform's own list of topics.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { answers, asked, button, click, open, type } from "./testkit";

const state = vi.hoisted(() => ({ person: { id: "u1", name: "Ana", email: "ana@example.test", kind: "member", admin: false, actor: null } as Record<string, unknown>, confirm: true, confirms: [] as string[] }));
vi.mock("@ferrum/client", async (original) => {
  const client = await original<typeof import("@ferrum/client")>();
  return { ...client, bootstrap: () => ({ ...(client.bootstrap() ?? {}), person: state.person }) as never };
});
vi.mock("@ferrum/kit", async (original) => ({
  ...(await original<typeof import("@ferrum/kit")>()),
  confirmDialog: async (o: { title: string }) => {
    state.confirms.push(o.title);
    return state.confirm;
  },
}));

vi.setConfig({ testTimeout: 30_000 });

const SECRET = `whsec_${"k3m9x7q2".repeat(5)}`;
const topic = (name: string, subscribable = true) => ({ topic: name, entity: name.split(".")[0], label: `${name} label`, subscribable });
const hook = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  url: `https://example.com/${id}`,
  topics: ["Customer.created"],
  is_active: true,
  owner: "u1",
  app: null,
  created_at: new Date().toISOString(),
  pending: 0,
  dead: 0,
  ...extra,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const posts = (path: string) => asked.filter((a) => a.method === "POST" && a.path === path);

beforeEach(() => {
  state.confirm = true;
  state.confirms.length = 0;
  state.person = { id: "u1", name: "Ana", email: "ana@example.test", kind: "member", admin: false, actor: null };
  localStorage.clear();
  sessionStorage.clear();
  answers["/api/webhooks"] = { webhooks: [hook("w1", "Zapier")] };
  answers["/api/webhooks/topics"] = { topics: [topic("Customer.created"), topic("Customer.updated"), topic("Customer.*"), topic("crm.lead_won", false)] };
});

/** Sets a select's value as a person choosing it. */
async function choose(el: Element | null, value: string) {
  expect(el, "the select is there").toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el!.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
}

describe("the webhooks page", () => {
  it("the webhooks page opens from the route table with the person's own", async () => {
    const { host, close } = await open("/webhooks");
    expect(host.textContent).toContain("Zapier");
    expect(host.textContent).toContain("https://example.com/w1");
    expect(asked.find((a) => a.path.startsWith("/api/webhooks") && a.method === "GET")?.path).toBe("/api/webhooks");
    await close();
  });

  it("an app's webhook shows the app and cannot be deleted here", async () => {
    answers["/api/webhooks"] = { webhooks: [hook("w2", "Sync", { app: "erp", owner: null })] };
    const { host, close } = await open("/webhooks");
    expect(host.querySelector('button[aria-label="Delete Sync"]')).toBeNull();
    await close();
  });

  it("a new webhook's secret is shown once and gone after closing", async () => {
    answers["/api/webhooks"] = (method: string) => (method === "POST" ? json(201, { id: "w9", secret: SECRET }) : { webhooks: [] });
    const { host, qc, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    await type(host.querySelector("#hook-name"), "Orders");
    await type(host.querySelector("#hook-url"), "https://example.com/orders");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(button(host, "Make the webhook"));
    expect(host.textContent).toContain(SECRET);
    // Held by the page's state only: no cache, storage or later request has it.
    const everywhere = JSON.stringify([
      qc.getMutationCache().getAll().map((m) => [m.state.data, m.state.variables, m.state.error]),
      qc.getQueryCache().getAll().map((q) => q.state.data),
      { ...localStorage },
      { ...sessionStorage },
      location.href,
      asked.filter((a) => a.method !== "POST").map((a) => [a.path, a.headers, a.body]),
    ]);
    expect(everywhere).not.toContain(SECRET);
    expect(everywhere).not.toContain("k3m9x7q2");
    await click(button(host, "Close"));
    expect(host.textContent).not.toContain(SECRET);
    await click(button(host, "A new webhook"));
    expect(host.textContent).not.toContain(SECRET);
    expect(host.textContent).not.toContain("k3m9x7q2");
    await close();
  });

  it("the secret goes when another webhook is made or one is deleted", async () => {
    let n = 0;
    answers["/api/webhooks"] = (method: string) => (method === "POST" ? json(201, { id: `w${++n}`, secret: n === 1 ? SECRET : "whsec_second" }) : { webhooks: [hook("w1", "Zapier")] });
    answers["/api/webhooks/w1"] = () => new Response(null, { status: 204 });
    const { host, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    await type(host.querySelector("#hook-name"), "Orders");
    await type(host.querySelector("#hook-url"), "https://example.com/orders");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(button(host, "Make the webhook"));
    expect(host.textContent).toContain(SECRET);
    // Another one made: the first's secret is gone, the second's is shown.
    await type(host.querySelector("#hook-name"), "Second");
    await type(host.querySelector("#hook-url"), "https://example.com/second");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(button(host, "Make the webhook"));
    expect(host.textContent).toContain("whsec_second");
    expect(host.textContent).not.toContain(SECRET);
    await click(host.querySelector('button[aria-label="Delete Zapier"]'));
    expect(state.confirms[0]).toContain("Delete Zapier");
    expect(host.textContent).not.toContain("whsec_second");
    await close();
  });

  it("a refused create takes the first webhook's secret from the page", async () => {
    let n = 0;
    answers["/api/webhooks"] = (method: string) => (method === "POST" ? (++n === 1 ? json(201, { id: "w1", secret: SECRET }) : json(422, { error: "validation_failed", message: "no" })) : { webhooks: [] });
    const { host, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    const fill = async (name: string) => {
      await type(host.querySelector("#hook-name"), name);
      await type(host.querySelector("#hook-url"), "https://example.com/orders");
      await click(host.querySelector('input[type="checkbox"]'));
      await click(button(host, "Make the webhook"));
    };
    await fill("First");
    expect(host.textContent).toContain(SECRET);
    await fill("Second");
    expect(host.textContent).not.toContain(SECRET);
    await close();
  });

  it("a failed create is not sent twice", async () => {
    answers["/api/webhooks"] = (method: string) => (method === "POST" ? json(503, { error: "unavailable", message: "try later" }) : { webhooks: [] });
    const { host, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    await type(host.querySelector("#hook-name"), "Orders");
    await type(host.querySelector("#hook-url"), "https://example.com/orders");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(button(host, "Make the webhook"));
    expect(posts("/api/webhooks")).toHaveLength(1);
    expect(host.textContent).toContain("delete it and make it again");
    await close();
  });

  it("a field's refusal is shown under its field", async () => {
    answers["/api/webhooks"] = (method: string) => (method === "POST" ? json(422, { error: "validation_failed", message: "invalid", fields: [{ field: "url", message: "the address must start with https://" }] }) : { webhooks: [] });
    const { host, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    await type(host.querySelector("#hook-name"), "Orders");
    await type(host.querySelector("#hook-url"), "http://example.com/orders");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(button(host, "Make the webhook"));
    expect(host.textContent).toContain("the address must start with https://");
    await close();
  });

  it("deliveries filter by status, and replay asks first then posts", async () => {
    const delivery = { id: "d1", topic: "Customer.created", status: "dead", attempts: 5, response_code: 500, last_error: "http 500", created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    answers["/api/webhooks/w1/deliveries"] = { deliveries: [delivery] };
    answers["/api/webhooks/w1/deliveries/d1/replay"] = () => new Response(null, { status: 204 });
    const { host, close } = await open("/webhooks");
    await click(host.querySelector('button[aria-label="Deliveries of Zapier"]'));
    expect(host.textContent).toContain("http 500");
    await choose(host.querySelector('select[aria-label="Show"]'), "dead");
    expect(asked.some((a) => a.path.startsWith("/api/webhooks/w1/deliveries") && a.path.includes("status=dead") && a.path.includes("limit=200"))).toBe(true);
    // Declined: nothing is sent.
    state.confirm = false;
    await click(host.querySelector('button[aria-label="Send delivery d1 again"]'));
    expect(state.confirms[0]).toContain("Send delivery d1 to https://example.com/w1 again");
    expect(posts("/api/webhooks/w1/deliveries/d1/replay")).toHaveLength(0);
    state.confirm = true;
    await click(host.querySelector('button[aria-label="Send delivery d1 again"]'));
    expect(posts("/api/webhooks/w1/deliveries/d1/replay")).toHaveLength(1);
    await close();
  });

  it("a refusal is the denied state, not an error", async () => {
    answers["/api/webhooks"] = () => json(403, { error: "forbidden", message: "webhooks are a member's own" });
    const { host, close } = await open("/webhooks");
    expect(host.querySelector('[data-state-kind="denied"]')).toBeTruthy();
    expect(host.querySelector('[data-state-kind="failed"]')).toBeNull();
    await close();
  });

  it("everyone's switch only for administrators", async () => {
    let o = await open("/webhooks");
    expect(o.host.textContent).not.toContain("Everyone's");
    await o.close();
    state.person = { ...state.person, admin: true };
    answers["/api/webhooks"] = { webhooks: [hook("w1", "Zapier"), hook("w3", "Theirs", { owner: "u2" }), hook("w4", "Gone", { owner: "u9" }), hook("w5", "Synced", { owner: null, app: "erp" })] };
    answers["/api/users"] = { users: [{ id: "u1", full_name: "Ana", email: "ana@example.test" }, { id: "u2", full_name: "Bo Lee", email: "bo@example.test" }] };
    o = await open("/webhooks");
    expect(o.host.textContent).toContain("Everyone's");
    expect(asked.filter((a) => a.path.includes("all=1"))).toHaveLength(0);
    await click(o.host.querySelector('input[type="checkbox"]'));
    expect(asked.some((a) => a.path === "/api/webhooks?all=1")).toBe(true);
    // The owners by name: you, a member by their name, someone the directory does not list, an app by its name.
    const owners = (name: string) => [...o.host.querySelectorAll("tbody tr")].find((r) => r.textContent?.includes(name))?.querySelectorAll("td")[7]?.textContent?.replace(/[\u2066-\u2069\u200e\u200f]/g, "");
    expect([owners("Zapier"), owners("Theirs"), owners("Gone"), owners("Synced")]).toEqual(["You", "Bo Lee", "Someone else", "erp"]);
    await o.close();
  });

  it("the twenty-first topic cannot be ticked", async () => {
    answers["/api/webhooks/topics"] = { topics: Array.from({ length: 25 }, (_, i) => topic(`Thing${String(i).padStart(2, "0")}.created`)) };
    const { host, close } = await open("/webhooks");
    await click(button(host, "A new webhook"));
    const boxes = () => [...host.querySelectorAll<HTMLInputElement>(".hub-topics input[type=checkbox]")];
    expect(boxes()).toHaveLength(25);
    for (const b of boxes().slice(0, 20)) await click(b);
    expect(boxes().filter((b) => b.checked)).toHaveLength(20);
    expect(boxes()[20].disabled).toBe(true);
    expect(boxes()[0].disabled).toBe(false);
    await close();
  });
});

describe("the events page", () => {
  it("the events page lists the platform's topics and shows a sample", async () => {
    answers["/api/webhooks/sample"] = { samples: [{ entity: "Customer", id: "c1", event: "created", actor: "u1", doc: { customer_name: "Globex" } }] };
    const { host, close } = await open("/events");
    expect(host.textContent).toContain("Customer.created");
    expect(host.textContent).toContain("Customer.*");
    expect(host.textContent).toContain("crm.lead_won");
    expect(host.textContent).toContain("told to apps and automations");
    // A package's event is not one a person subscribes to: no sample for it.
    expect(host.querySelector('button[aria-label="Sample of crm.lead_won"]')).toBeNull();
    await click(host.querySelector('button[aria-label="Sample of Customer.created"]'));
    expect(asked.some((a) => a.path === "/api/webhooks/sample?topic=Customer.created")).toBe(true);
    expect(host.textContent).toContain("Globex");
    answers["/api/webhooks/sample"] = { samples: [] };
    await click(host.querySelector('button[aria-label="Sample of Customer.updated"]'));
    expect(host.textContent).toContain("No record of this kind you may read yet.");
    await close();
  });
});
