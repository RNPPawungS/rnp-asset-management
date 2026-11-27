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

/** One row of an asset CSV import: imported as a new asset, or not imported with the reason. */
export type AssetImportRow = {
  line: number; title: string; rnp_code: string; serial_number: string; category: string; location: string;
  status: "added" | "failed"; reason?: string; asset?: { id: number; code: string }; note?: string;
};
export type AssetImportResult = { id: string; at: string; file: string; rows: AssetImportRow[] };

const assetStore: Map<string, AssetImportResult> = ((globalThis as any).__assetImports ??= new Map());

export function saveAssetImportResult(file: string, rows: AssetImportRow[]) {
  const id = crypto.randomUUID();
  assetStore.set(id, { id, at: new Date().toISOString(), file, rows });
  while (assetStore.size > KEEP) assetStore.delete(assetStore.keys().next().value!);
  return id;
}

export const getAssetImportResult = (id: string) => assetStore.get(id);
