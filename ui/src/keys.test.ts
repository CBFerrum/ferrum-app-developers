import { describe, expect, it } from "vitest";
import { networksOf, recordsScope, scopeGrants } from "./keys";

describe("a key's narrowing", () => {
  it("writes a records scope as the platform reads it, the types in order and each type's verbs in the platform's order", () => {
    expect(recordsScope({ SalesInvoice: ["create", "read"], Customer: ["read"] })).toBe("records:Customer=read;SalesInvoice=read+create");
  });
  it("grants nothing for a type with no verb, and no scope when nothing is granted", () => {
    expect(recordsScope({ Customer: [] })).toBeNull();
    expect(recordsScope({ Customer: [], Item: ["read"] })).toBe("records:Item=read");
    expect(recordsScope({})).toBeNull();
  });
  it("reads a scope back for the list", () => {
    expect(scopeGrants("records:Customer=read;Item=read+write")).toEqual({ grants: [["Customer", ["read"]], ["Item", ["read", "write"]]] });
    expect(scopeGrants("dav")).toEqual({ word: "dav" });
    expect(scopeGrants(null)).toEqual({});
  });
  it("takes networks divided by commas, spaces or lines", () => {
    expect(networksOf("10.0.0.0/8, 2001:db8::/32\n192.168.1.0/24  ")).toEqual(["10.0.0.0/8", "2001:db8::/32", "192.168.1.0/24"]);
    expect(networksOf("  ")).toEqual([]);
  });
});
