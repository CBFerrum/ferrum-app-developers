// What a key may be narrowed to, written as the platform reads it (docs/api.md, `POST /api/auth/api_keys`): where it
// works from, and which records and operations it reaches. The platform checks both again; these only write them.

/** What a records key may do to a record type, as the platform names the verbs. */
export const VERBS = ["read", "write", "create", "delete", "submit", "cancel", "export", "import"] as const;

/** Record type to the verbs granted on it. */
export type Grants = Record<string, string[]>;

/** `records:Customer=read;SalesInvoice=read+create`: only the types with a verb; `null` when nothing is granted. */
export function recordsScope(grants: Grants): string | null {
  const parts = Object.entries(grants)
    .filter(([, verbs]) => verbs.length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([entity, verbs]) => `${entity}=${VERBS.filter((v) => verbs.includes(v)).join("+")}`);
  return parts.length ? `records:${parts.join(";")}` : null;
}

/** A key's scope, read back for the list: `[type, verbs]` pairs of a records key, else the scope as one word. */
export function scopeGrants(scope: string | null): { word?: string; grants?: [string, string[]][] } {
  if (!scope) return {};
  if (!scope.startsWith("records:")) return { word: scope };
  return { grants: scope.slice("records:".length).split(";").filter(Boolean).map((g) => { const [entity, verbs = ""] = g.split("="); return [entity, verbs.split("+").filter(Boolean)] as [string, string[]]; }) };
}

/** Networks typed on separate lines or divided by commas or spaces; the platform parses each one. */
export function networksOf(text: string): string[] {
  return text.split(/[\s,]+/).filter(Boolean);
}
