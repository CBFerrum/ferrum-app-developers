import { describe, expect, it } from "vitest";
import { operations, requestPath, search } from "./openapi";

const spec = {
  paths: {
    "/api/v1/Customer": { get: { tags: ["Customer"], summary: "List" }, post: { tags: ["Customer"], requestBody: {} } },
    "/api/v1/Customer/{id}": {
      get: { tags: ["Customer"], parameters: [{ name: "id", in: "path" as const, required: true }, { name: "fields", in: "query" as const }] },
      delete: { tags: ["Customer"] },
    },
    "/api/v1/Address": { get: { tags: ["Address"] } },
  },
};

describe("the reference", () => {
  it("lists operations by tag, path and method", () => {
    expect(operations(spec).map((o) => o.id)).toEqual([
      "get /api/v1/Address",
      "get /api/v1/Customer",
      "post /api/v1/Customer",
      "get /api/v1/Customer/{id}",
      "delete /api/v1/Customer/{id}",
    ]);
    expect(operations(spec)[2].body).toBe(true);
  });

  it("finds operations by every word", () => {
    expect(search(operations(spec), "customer delete").map((o) => o.id)).toEqual(["delete /api/v1/Customer/{id}"]);
    expect(search(operations(spec), "")).toHaveLength(5);
  });

  it("fills a path's parameters, encoded, and says what is missing", () => {
    const op = operations(spec).find((o) => o.id === "get /api/v1/Customer/{id}")!;
    expect(requestPath(op, {})).toEqual({ path: "/api/v1/Customer/{id}", missing: ["id"] });
    expect(requestPath(op, { id: "a b", fields: "name, email" })).toEqual({ path: "/api/v1/Customer/a%20b?fields=name%2C%20email", missing: [] });
  });

  it("refuses . and .. as a path value, so a value cannot walk out of the operation's address", () => {
    const op = operations(spec).find((o) => o.id === "get /api/v1/Customer/{id}")!;
    expect(requestPath(op, { id: ".." }).missing).toEqual(["id"]);
    expect(requestPath(op, { id: " . " }).missing).toEqual(["id"]);
    expect(requestPath(op, { id: "..a" }).missing).toEqual([]);
  });

  it("takes a path item's parameters, the operation's winning", () => {
    const ops = operations({
      paths: {
        "/api/v1/Customer/{id}": {
          parameters: [{ name: "id", in: "path" as const, required: true, description: "path item's" }],
          get: { tags: ["Customer"] },
          patch: { tags: ["Customer"], parameters: [{ name: "id", in: "path" as const, required: true, description: "its own" }, { name: "If-Match", in: "header" as const }] },
        },
      },
    });
    expect(ops.find((o) => o.method === "GET")!.parameters.map((p) => p.description)).toEqual(["path item's"]);
    expect(ops.find((o) => o.method === "PATCH")!.parameters.map((p) => `${p.name}:${p.description ?? ""}`)).toEqual(["id:its own", "If-Match:"]);
  });

  it("reads a per-app document: paths under the server's address, the capability, its effect, answer and tag", () => {
    const ops = operations({
      servers: [{ url: "https://acme.example/api/" }],
      components: { schemas: { Lead: { type: "object", properties: { id: { type: "string" } } } } },
      paths: {
        "/capabilities/crm.lead.create/invoke": {
          post: {
            operationId: "crm.lead.create",
            deprecated: true,
            "x-ferrum-capability": { effect: "transactional_action" },
            requestBody: { content: { "application/json": { schema: { type: "object", properties: { input: { $ref: "#/components/schemas/Lead" } } } } } },
            responses: { "200": { content: { "application/json": { schema: { $ref: "#/components/schemas/Lead" } } } } },
          },
        },
      },
    });
    expect(ops).toHaveLength(1);
    expect([ops[0].path, ops[0].operationId, ops[0].effect, ops[0].tag, ops[0].deprecated]).toEqual(["/api/capabilities/crm.lead.create/invoke", "crm.lead.create", "transactional_action", "lead", true]);
    // A reference inside a schema is resolved too.
    expect(ops[0].bodySchema?.properties?.input?.properties?.id?.type).toBe("string");
    expect(ops[0].response?.properties?.id?.type).toBe("string");
  });

  it("a workspace document has no server address: its paths are whole", () => {
    expect(operations({ paths: { "/api/v1/Customer": { get: { tags: ["Customer"] } } } })[0].path).toBe("/api/v1/Customer");
  });
});
