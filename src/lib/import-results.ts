import crypto from "node:crypto";

export type ImportRowStatus = "added" | "updated" | "skipped" | "failed";
export type ImportRow = { line: number; code: string; name: string; position: string; department: string; status: ImportRowStatus; reason?: string };
export type ImportResult = { id: string; at: string; file: string; rows: ImportRow[] };

/**
 * Recent import results, kept in memory so the status page can show every row without squeezing
 * them into the URL. Lost on restart, which is fine: the status page is only read right after an import.
 */
const store: Map<string, ImportResult> = ((globalThis as any).__memberImports ??= new Map());
const KEEP = 20;

export function saveImportResult(file: string, rows: ImportRow[]) {
  const id = crypto.randomUUID();
  store.set(id, { id, at: new Date().toISOString(), file, rows });
  while (store.size > KEEP) store.delete(store.keys().next().value!);
  return id;
}

export const getImportResult = (id: string) => store.get(id);
