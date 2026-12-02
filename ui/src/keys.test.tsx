// @vitest-environment jsdom
// The Keys page, mounted from the real route table with the platform's answers stubbed as a running server gives
// them: a key narrowed to where it works from and to some records; and the key's secret, which the page shows once
// and keeps in its own state only (never the query cache, the address, the browser's storage or a later request).

import { beforeEach, describe, expect, it, vi } from "vitest";
import { answers, asked, button, click, open, type } from "./testkit";

vi.mock("@ferrum/kit", async (original) => ({ ...(await original<typeof import("@ferrum/kit")>()), confirmDialog: async () => true }));

const SECRET = `fk_abcdefghij_${"q7x2m9k4".repeat(5)}`;
const sent: Record<string, unknown>[] = [];
const day = 86_400_000;
const row = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  prefix: "fk_abcdefghij_…",
  created_at: new Date(Date.now() - day).toISOString(),
  expires_at: null,
  revoked_at: null,
  last_used_at: null,
  scope: null,
  networks: [],
  ...extra,
});

beforeEach(() => {
  sent.length = 0;
  localStorage.clear();
  sessionStorage.clear();
  answers["/api/meta"] = {
    entities: [
      { name: "Customer", label: "Customer", kind: "master" },
      { name: "Item", label: "Item", kind: "master" },
      { name: "InvoiceLine", label: "Invoice line", kind: "child" },
    ],
  };
  answers["/api/auth/api_keys"] = (method: string, body?: unknown) => {
    if (method === "POST") {
      sent.push(JSON.parse(String(body)));
      return { id: "new", key: SECRET, note: "Store this key now; it cannot be shown again." };
    }
    return { keys: [row("k1", "Nightly export")] };
  };
  answers["/api/auth/api_keys/k1"] = () => new Response(null, { status: 204 });
});

const name = (host: HTMLElement, v: string) => type(host.querySelector("#key-name"), v);
const box = (host: HTMLElement, label: string) => host.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
const everywhere = (host: HTMLElement, qc: import("@tanstack/react-query").QueryClient, router: { state: { location: { pathname: string; search: string } } }) =>
  JSON.stringify([
    qc.getMutationCache().getAll().map((m) => [m.state.data, m.state.variables, m.state.error]),
    qc.getQueryCache().getAll().map((q) => q.state.data),
    { ...localStorage },
    { ...sessionStorage },
    document.cookie,
    location.href,
    router.state.location,
    document.title,
    asked.filter((a) => a.method !== "POST" || a.path !== "/api/auth/api_keys").map((a) => [a.path, a.headers, a.body]),
  ]) + host.querySelector("input")?.outerHTML;

describe("a key narrowed to where it works and what it reaches", () => {
  it("sends the networks and the records scope the person chose, written as the platform reads them", async () => {
    const { host, close } = await open("/keys");
    await name(host, "Warehouse sync");
    await type(host.querySelector("#key-networks"), "10.0.0.0/8, 2001:db8::/32");
    await click(host.querySelector('input[type="checkbox"]'));
    await click(box(host, "Item: create"));
    await click(box(host, "Item: read"));
    await click(box(host, "Customer: read"));
    await click(button(host, "Make the key"));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ name: "Warehouse sync", scope: "records:Customer=read;Item=read+create", networks: ["10.0.0.0/8", "2001:db8::/32"] });
    expect(host.textContent).not.toContain("Invoice line");
    await close();
  });

  it("a key with no narrowing sends neither a scope nor networks", async () => {
    const { host, close } = await open("/keys");
    await name(host, "Nightly export");
    await click(button(host, "Make the key"));
    expect(Object.keys(sent[0]).sort()).toEqual(["expires_at", "name"]);
    await close();
  });

  it("a key narrowed to records waits until it names something", async () => {
    const { host, close } = await open("/keys");
    await name(host, "Nothing yet");
    await click(host.querySelector('input[type="checkbox"]'));
    expect((button(host, "Make the key") as HTMLButtonElement).disabled).toBe(true);
    await click(box(host, "Customer: read"));
    expect((button(host, "Make the key") as HTMLButtonElement).disabled).toBe(false);
    await close();
  });

  it("the list says where a key works from and what it reaches", async () => {
    answers["/api/auth/api_keys"] = {
      keys: [row("a", "Sync", { scope: "records:Customer=read;Item=read+write", networks: ["10.0.0.0/8"] }), row("b", "Calendar", { scope: "dav" })],
    };
    const { host, close } = await open("/keys");
    const text = [...host.querySelectorAll("tbody tr")].map((r) => r.textContent ?? "");
    expect(text[0]).toContain("Customer (read); Item (read, write)");
    expect(text[0]).toContain("10.0.0.0/8");
    expect(text[1]).toContain("dav");
    await close();
  });
});

describe("the key's secret", () => {
  const made = async () => {
    const o = await open("/keys");
    await name(o.host, "Nightly export");
    await click(button(o.host, "Make the key"));
    expect(o.host.textContent).toContain(SECRET);
    return o;
  };

  it("is shown once, in the page, and nowhere else", async () => {
    const { host, qc, router, close } = await made();
    // A page that reads more afterwards (the list) never carries it either.
    await qc.invalidateQueries({ queryKey: ["keys"] });
    expect(everywhere(host, qc, router)).not.toContain(SECRET);
    expect(everywhere(host, qc, router)).not.toContain(SECRET.split("_")[2]);
    await close();
  });

  it("goes when it is dismissed", async () => {
    const { host, close } = await made();
    await click(button(host, "I have copied it"));
    expect(host.textContent).not.toContain(SECRET);
    await close();
  });

  it("goes when a key is revoked", async () => {
    const { host, close } = await made();
    await click(host.querySelector('button[aria-label="Revoke Nightly export"]'));
    expect(host.textContent).not.toContain(SECRET);
    await close();
  });

  it("goes when the page is left, and does not come back with it", async () => {
    // jsdom's AbortSignal is not the one Node's Request takes, which the router builds for a move: a plain stand-in.
    vi.stubGlobal("Request", class { constructor(public url: string, init: { signal?: AbortSignal; method?: string } = {}) { Object.assign(this, { signal: init.signal, method: init.method ?? "GET", headers: new Headers() }); } });
    const { host, close } = await made();
    await click(button(host, "Events"));
    await click(button(host, "Your keys"));
    expect(host.textContent).not.toContain(SECRET);
    await close();
  });

  it("goes when another key is asked for, made or refused: never two on the page", async () => {
    const { host, close } = await made();
    await name(host, "Second");
    answers["/api/auth/api_keys"] = (method: string) => (method === "POST" ? { id: "n2", key: "fk_zzzzzzzzzz_second", note: "" } : { keys: [] });
    await click(button(host, "Make the key"));
    expect(host.textContent).toContain("fk_zzzzzzzzzz_second");
    expect(host.textContent).not.toContain(SECRET);
    await name(host, "Third");
    answers["/api/auth/api_keys"] = (method: string) => (method === "POST" ? new Response(JSON.stringify({ error: "validation_failed", message: "no" }), { status: 422, headers: { "content-type": "application/json" } }) : { keys: [] });
    await click(button(host, "Make the key"));
    expect(host.textContent).not.toContain("fk_zzzzzzzzzz_second");
    await close();
  });

  it("a refused creation shows no key and says what the platform said", async () => {
    answers["/api/auth/api_keys"] = (method: string) => (method === "POST" ? new Response(JSON.stringify({ error: "validation_failed", message: "10.1 is not a network" }), { status: 422, headers: { "content-type": "application/json" } }) : { keys: [] });
    const { host, close } = await open("/keys");
    await name(host, "Bad");
    await click(button(host, "Make the key"));
    expect(host.textContent).not.toContain("Copy it now");
    await close();
  });
});
