// @vitest-environment jsdom
// The sandbox page mounted from the real route table with the platform's answers stubbed (`/api/admin/sandboxes`, API-7):
// off where the operator allows none, a request that lists and deletes, what the copy leaves out, and a refusal.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { answers, asked, button, click, open, type } from "./testkit";

const state = vi.hoisted(() => ({ confirms: [] as string[] }));
vi.mock("@ferrum/kit", async (original) => ({
  ...(await original<typeof import("@ferrum/kit")>()),
  confirmDialog: async (o: { title: string }) => {
    state.confirms.push(o.title);
    return true;
  },
}));

const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const box = (slug: string, st = "ready") => ({ slug, address: `${slug}.example.com`, created_at: new Date().toISOString(), ends_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), state: st });
const posts = () => asked.filter((a) => a.method === "POST" && a.path === "/api/admin/sandboxes");

beforeEach(() => {
  state.confirms.length = 0;
  answers["/api/admin/sandboxes"] = { allowed: 3, sandboxes: [] };
});

describe("the sandbox page", () => {
  it("off when the operator has not allowed it", async () => {
    answers["/api/admin/sandboxes"] = () => json(404, { error: "not_found", message: "not offered" });
    let o = await open("/sandbox");
    expect(o.host.textContent).toContain("Sandboxes are not offered on this installation.");
    expect(button(o.host, "Make the sandbox")).toBeUndefined();
    expect(o.host.querySelector('[data-state-kind="failed"]')).toBeNull();
    await o.close();
    answers["/api/admin/sandboxes"] = { allowed: 0, sandboxes: [] };
    o = await open("/sandbox");
    expect(o.host.textContent).toContain("Sandboxes are not offered on this installation.");
    await o.close();
  });

  it("requests, lists and deletes", async () => {
    let made = false;
    answers["/api/admin/sandboxes"] = (method: string) => {
      if (method === "POST") {
        made = true;
        return { job: "j1" };
      }
      return { allowed: 3, sandboxes: made ? [box("trial", "copying")] : [] };
    };
    answers["/api/admin/sandboxes/trial"] = () => new Response(null, { status: 204 });
    const { host, close } = await open("/sandbox");
    expect(host.textContent).toContain("You have no sandboxes.");
    await type(host.querySelector("#sandbox-name"), "trial");
    await click(button(host, "Make the sandbox"));
    expect(posts()).toHaveLength(1);
    const sent = JSON.parse(posts()[0].body ?? "null");
    expect(sent.as).toBe("trial");
    expect(sent.until).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(host.textContent).toContain("trial.example.com");
    expect(host.textContent).toContain("Copying");
    expect(host.querySelector('a[href="https://trial.example.com"]')).toBeTruthy();
    await click(host.querySelector('button[aria-label="Delete trial"]'));
    expect(state.confirms[0]).toContain("Delete the sandbox trial");
    expect(asked.some((a) => a.method === "DELETE" && a.path === "/api/admin/sandboxes/trial")).toBe(true);
    await close();
  });

  it("says personal data and files are not copied", async () => {
    const { host, close } = await open("/sandbox");
    expect(host.textContent).toContain("without personal data, free text or files");
    await close();
  });

  it("the date is at most thirty days ahead and a day after today", async () => {
    const { host, close } = await open("/sandbox");
    const date = host.querySelector("#sandbox-until") as HTMLInputElement;
    const day = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };
    expect([date.min, date.max]).toEqual([day(1), day(30)]);
    await close();
  });

  it("a field's refusal is shown under its field", async () => {
    answers["/api/admin/sandboxes"] = (method: string) => (method === "POST" ? json(422, { error: "validation_failed", message: "invalid", fields: [{ field: "as", message: "that name is taken" }] }) : { allowed: 3, sandboxes: [] });
    const { host, close } = await open("/sandbox");
    await type(host.querySelector("#sandbox-name"), "trial");
    await click(button(host, "Make the sandbox"));
    expect(host.textContent).toContain("that name is taken");
    await close();
  });

  it("no more are made at the operator's limit", async () => {
    answers["/api/admin/sandboxes"] = { allowed: 1, sandboxes: [box("one")] };
    const { host, close } = await open("/sandbox");
    await type(host.querySelector("#sandbox-name"), "two");
    expect((button(host, "Make the sandbox") as HTMLButtonElement).disabled).toBe(true);
    await close();
  });

  it("refused for a member", async () => {
    answers["/api/admin/sandboxes"] = () => json(403, { error: "forbidden", message: "administrators only" });
    const { host, close } = await open("/sandbox");
    expect(host.querySelector('[data-state-kind="denied"]')).toBeTruthy();
    expect(host.querySelector('[data-state-kind="failed"]')).toBeNull();
    expect(button(host, "Make the sandbox")).toBeUndefined();
    await close();
  });
});
