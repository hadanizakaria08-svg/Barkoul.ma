export type PageResult<T> = {
  data: T[] | null;
  error: { message: string; code?: string; details?: string } | null;
};

/** Only the explicitly optional commission table may be treated as an empty collection. */
export function isMissingCommissionChargesTable(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof candidate.code === "string" ? candidate.code : "";
  const description = [candidate.message, candidate.details]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return description.includes("commission_charges")
    && (code === "PGRST205" || code === "42P01");
}

/** Load a complete ordered result in bounded pages instead of silently truncating at one limit. */
export async function loadAllRows<T>(
  loadPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = 500,
): Promise<PageResult<T>> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError("pageSize must be a positive integer");
  }

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await loadPage(from, from + pageSize - 1);
    if (page.error) return { data: null, error: page.error };
    if (page.data === null) {
      return { data: null, error: { message: "Page returned no data without an explicit error" } };
    }
    const items = page.data;
    rows.push(...items);
    if (items.length < pageSize) break;
  }
  return { data: rows, error: null };
}

/** Build an O(1) lookup for related dashboard rows after pagination completes. */
export function indexRowsById<T extends { id: string | number }>(rows: readonly T[]): Map<T["id"], T> {
  return new Map(rows.map((row) => [row.id, row]));
}
