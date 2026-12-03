// @vitest-environment jsdom
// The reference per app and audience (`/api/capabilities/openapi.json?app=&audience=`), mounted from the real route table
// with the platform's answers stubbed: an app's operations for who may call them, and a change tried as a dry run
// (`?dry_run=1`, which changes nothing) before it can be run for real, asked first.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answers, asked, button, click, open, type } from "./testkit";

const confirm = vi.hoisted(() => ({ answer: true, asked: [] as { title: string; message: string }[] }));
vi.mock("@ferrum/kit", async (original) => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const kit = await original<typeof import("@ferrum/kit")>();
  return {
    ...kit,
    confirmDialog: async (o: { title: string; message?: unknown }) => {
      const message = typeof o.message === "string" ? o.message : renderToStaticMarkup(o.message as never).replace(/<[^>]*>/g, "");
      confirm.asked.push({ title: o.title, message });
      return confirm.answer;
    },
  };
});

const CREATE = "/api/capabilities/crm.lead.create/invoke";
const LIST = "/api/capabilities/crm.lead.list/invoke";
const SYNC = "/api/capabilities/crm.lead.sync/invoke";
const body = (input: object) => ({ content: { "application/json": { schema: { type: "object", properties: { input, version: { type: "integer" } }, required: ["input"] } } } });
const answerOf = (schema: object) => ({ "200": { content: { "application/json": { schema } } } });
const doc = {
  openapi: "3.1.0",
  servers: [{ url: "https://acme.example/api" }],
  paths: {
    "/capabilities/crm.lead.create/invoke": {
      post: {
        operationId: "crm.lead.create",
        summary: "Create a lead",
        parameters: [{ name: "Idempotency-Key", in: "header", required: true }],
        requestBody: body({ type: "object", properties: { name: { type: "string" } }, required: ["name"] }),
        responses: answerOf({ type: "object", properties: { result: { type: "object", properties: { id: { type: "string" } } } } }),
        "x-ferrum-capability": { effect: "transactional_action" },
      },
    },
    "/capabilities/crm.lead.list/invoke": {
      get: { operationId: "crm.lead.list", summary: "List leads", parameters: [{ name: "limit", in: "query" }], "x-ferrum-capability": { effect: "query" } },
    },
    "/capabilities/crm.lead.sync/invoke": {
      post: { operationId: "crm.lead.sync", summary: "Push leads to the mail service", requestBody: body({ type: "object" }), "x-ferrum-capability": { effect: "external_effect" } },
    },
  },
};
const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const changes = () => asked.filter((a) => a.method === "POST" && a.path.startsWith("/api/capabilities/"));
const textarea = (host: HTMLElement) => host.querySelector(".hub-op-body textarea");

beforeEach(() => {
  confirm.answer = true;
  confirm.asked.length = 0;
  (globalThis as { ferrum?: unknown }).ferrum = { shell: { apps: async () => [{ id: "crm", app: "crm", title: "CRM", url: "/crm/" }] } };
  answers["/api/capabilities/openapi.json"] = doc;
  answers[CREATE] = () => ({ dry_run: true, changes: [{ entity: "Lead", op: "insert" }] });
  answers[LIST] = { result: { rows: [] } };
});
afterEach(() => {
  delete (globalThis as { ferrum?: unknown }).ferrum;
});

describe("the reference per app", () => {
  it("reference lists an app's operations for an audience", async () => {
    const { host, close } = await open("/reference?app=crm");
    expect(asked.some((a) => a.path === "/api/capabilities/openapi.json?app=crm&audience=staff")).toBe(true);
    expect(host.textContent).toContain(CREATE);
    expect(host.textContent).toContain("Create a lead");
    expect(host.textContent).toContain("operations of CRM");
    expect(host.textContent).toContain("transactional_action");
    await close();
  });

  it("the audience is a choice in the address, and the app picker lists the launcher's apps", async () => {
    const { host, close } = await open("/reference");
    const picker = host.querySelector('select[aria-label="App"]') as HTMLSelectElement;
    expect([...picker.options].map((o) => o.textContent)).toEqual(["Records of the workspace", "CRM"]);
    await close();
  });

  it("an app not open to customer apps says so", async () => {
    answers["/api/capabilities/openapi.json"] = () => json(404, { error: "not_found", message: "there is no such app" });
    const { host, close } = await open("/reference?app=crm&audience=customer");
    expect(asked.some((a) => a.path === "/api/capabilities/openapi.json?app=crm&audience=customer")).toBe(true);
    expect(host.textContent).toContain("CRM is not open to customer apps here.");
    expect(host.querySelector('[data-state-kind="failed"]')).toBeNull();
    await close();
  });

  it("the document can be downloaded", async () => {
    const { host, close } = await open("/reference?app=crm");
    expect(button(host, "Download OpenAPI")).toBeTruthy();
    await close();
  });
});

describe("trying an operation of an app", () => {
  const openCreate = async () => {
    const o = await open("/reference?app=crm");
    await click(button(o.host, CREATE));
    return o;
  };

  it("try runs a change as a dry run", async () => {
    const { host, close } = await openCreate();
    expect(JSON.parse((textarea(host) as HTMLTextAreaElement).value)).toEqual({ input: { name: "" } });
    expect((button(host, "Run it for real") as HTMLButtonElement).disabled).toBe(true);
    await type(textarea(host), '{"input": {"name": "Ana"}}');
    await click(button(host, "Try it as a dry run"));
    expect(changes()).toHaveLength(1);
    expect(changes()[0].path).toBe(`${CREATE}?dry_run=1`);
    expect(JSON.parse(changes()[0].body ?? "null")).toEqual({ input: { name: "Ana" } });
    expect(changes()[0].headers["idempotency-key"]).toBeUndefined();
    expect(confirm.asked).toEqual([]);
    expect(host.textContent).toContain("nothing was changed");
    expect((button(host, "Run it for real") as HTMLButtonElement).disabled).toBe(false);
    await close();
  });

  it("a real run asks first", async () => {
    const { host, close } = await openCreate();
    await type(textarea(host), '{"input": {"name": "Ana"}}');
    await click(button(host, "Try it as a dry run"));
    confirm.answer = false;
    await click(button(host, "Run it for real"));
    expect(confirm.asked).toHaveLength(1);
    expect(confirm.asked[0].message).toContain("This is real");
    expect(confirm.asked[0].message).toContain("crm.lead.create");
    expect(changes()).toHaveLength(1);
    confirm.answer = true;
    await click(button(host, "Run it for real"));
    expect(changes()).toHaveLength(2);
    expect(changes()[1].path).toBe(CREATE);
    expect(changes()[1].headers["idempotency-key"]).toMatch(/.{8,}/);
    await close();
  });

  it("a changed request needs its own dry run before it can be run for real", async () => {
    const { host, close } = await openCreate();
    await type(textarea(host), '{"input": {"name": "Ana"}}');
    await click(button(host, "Try it as a dry run"));
    await type(textarea(host), '{"input": {"name": "Bo"}}');
    expect((button(host, "Run it for real") as HTMLButtonElement).disabled).toBe(true);
    await close();
  });

  it("one that reaches outside is only tried as a dry run", async () => {
    answers[SYNC] = () => ({ dry_run: true, changes: [] });
    const { host, close } = await open("/reference?app=crm");
    await click(button(host, SYNC));
    expect(button(host, "Run it for real")).toBeUndefined();
    expect(host.querySelector(".hub-op-body")?.textContent).toContain("a dry run sends nothing");
    await click(button(host, "Try it as a dry run"));
    expect(changes()[0].path).toBe(`${SYNC}?dry_run=1`);
    await close();
  });

  it("a query of an app is run without asking and without a key", async () => {
    const { host, close } = await open("/reference?app=crm");
    await click(button(host, LIST));
    await click(button(host, "Send"));
    expect(confirm.asked).toEqual([]);
    expect(asked.some((a) => a.method === "GET" && a.path === LIST)).toBe(true);
    await close();
  });
});
