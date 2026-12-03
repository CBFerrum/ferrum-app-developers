// What the Developer Hub reads of the workspace's OpenAPI document (`/api/openapi.json`, built from
// its metadata): operations by tag and a path with its parameters filled in. The events webhooks and service
// apps hear of are the platform's own list (`/api/webhooks/topics`), not worked out here.

export interface Parameter {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required?: boolean;
  description?: string;
  schema?: { type?: string; format?: string; enum?: unknown[] };
}

/** A JSON Schema as the workspace's document writes one (server/src/openapi.rs `field_schema`). */
export interface Schema {
  type?: string | string[];
  format?: string;
  enum?: unknown[];
  readOnly?: boolean;
  writeOnly?: boolean;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  $ref?: string;
}

export interface Operation {
  id: string;
  method: string;
  path: string;
  tag: string;
  summary: string;
  parameters: Parameter[];
  body: boolean;
  /** The JSON body's schema, a `$ref` to the document's components resolved (to a few levels). */
  bodySchema?: Schema;
  /** The success answer's schema (200 or 201), resolved the same way. */
  response?: Schema;
  /** In a per-app document (`/api/capabilities/openapi.json`): the capability's id, its effect and whether it is deprecated. */
  operationId?: string;
  effect?: string;
  deprecated?: boolean;
}

interface SpecOperation {
  tags?: string[];
  summary?: string;
  operationId?: string;
  parameters?: Parameter[];
  requestBody?: { content?: Record<string, { schema?: Schema }> };
  responses?: Record<string, { content?: Record<string, { schema?: Schema }> } | undefined>;
  deprecated?: boolean;
  "x-ferrum-capability"?: { effect?: string };
}

export interface Spec {
  /** A per-app document's base (`https://host/api`): its paths are relative to it. */
  servers?: { url: string }[];
  components?: { schemas?: Record<string, Schema> };
  /** A path item: its methods, and parameters every method of the path shares (a record's `id`). */
  paths?: Record<string, { parameters?: Parameter[] } & Partial<Record<string, SpecOperation | Parameter[]>>>;
}

const METHODS = ["get", "post", "put", "patch", "delete"];

/** Every operation of a document, sorted by tag, then path, then method. */
export function operations(spec: Spec): Operation[] {
  const out: Operation[] = [];
  const resolve = (s: Schema | undefined, depth = 0): Schema | undefined => {
    const target = s?.$ref ? spec.components?.schemas?.[s.$ref.replace("#/components/schemas/", "")] : s;
    if (!target || depth >= 4) return target;
    const copy: Schema = { ...target };
    if (target.properties) copy.properties = Object.fromEntries(Object.entries(target.properties).map(([k, v]) => [k, resolve(v, depth + 1) ?? v]));
    if (target.items) copy.items = resolve(target.items, depth + 1) ?? target.items;
    return copy;
  };
  // A per-app document's paths are relative to its server's address (`/api`); the workspace's own are whole.
  const base = (() => {
    const url = spec.servers?.[0]?.url;
    if (!url) return "";
    try {
      return new URL(url, "http://base.invalid").pathname.replace(/\/+$/, "");
    } catch {
      return "";
    }
  })();
  for (const [relative, item] of Object.entries(spec.paths ?? {})) {
    const path = base && !relative.startsWith(`${base}/`) ? `${base}${relative}` : relative;
    const shared = item.parameters ?? [];
    for (const method of METHODS) {
      const op = item[method] as SpecOperation | undefined;
      if (!op) continue;
      // The operation's own parameter replaces the path item's of the same name and place (OpenAPI 3.1).
      const own = op.parameters ?? [];
      const parameters = [...shared.filter((p) => !own.some((o) => o.name === p.name && o.in === p.in)), ...own];
      const answer = op.responses?.["200"] ?? op.responses?.["201"];
      out.push({
        id: `${method} ${path}`,
        method: method.toUpperCase(),
        path,
        tag: op.tags?.[0] ?? (op.operationId ? (op.operationId.split(".")[1] ?? "Other") : "Other"),
        summary: op.summary ?? "",
        parameters,
        body: op.requestBody !== undefined,
        bodySchema: resolve(op.requestBody?.content?.["application/json"]?.schema),
        response: resolve(answer?.content?.["application/json"]?.schema),
        operationId: op.operationId,
        effect: op["x-ferrum-capability"]?.effect,
        deprecated: op.deprecated,
      });
    }
  }
  const order = (m: string) => METHODS.indexOf(m.toLowerCase());
  return out.sort((a, b) => a.tag.localeCompare(b.tag) || a.path.localeCompare(b.path) || order(a.method) - order(b.method));
}

/** Operations whose tag, path or summary hold every word of `q`. */
export function search(ops: Operation[], q: string): Operation[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return ops.filter((o) => words.every((w) => `${o.tag} ${o.path} ${o.summary} ${o.method}`.toLowerCase().includes(w)));
}

/** The request's path: path parameters filled in (encoded), query parameters that have a value. */
export function requestPath(op: Operation, values: Record<string, string>): { path: string; missing: string[] } {
  const missing: string[] = [];
  let path = op.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = values[name]?.trim();
    // "." and ".." would walk the address out of the operation's own (a/b/../c is a/c): not a value.
    if (!v || v === "." || v === "..") {
      missing.push(name);
      return `{${name}}`;
    }
    return encodeURIComponent(v);
  });
  const query = op.parameters
    .filter((p) => p.in === "query" && values[p.name]?.trim())
    .map((p) => `${encodeURIComponent(p.name)}=${encodeURIComponent(values[p.name].trim())}`);
  if (query.length) path += `?${query.join("&")}`;
  return { path, missing };
}
