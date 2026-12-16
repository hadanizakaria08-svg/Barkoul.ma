import assert from "node:assert/strict";
import test from "node:test";
import { indexRowsById, isMissingCommissionChargesTable, loadAllRows } from "./pagination.ts";

test("loads every page and preserves order without truncating at 500 rows", async () => {
  const calls: Array<[number, number]> = [];
  const rows = Array.from({ length: 1_205 }, (_, id) => ({ id }));
  const result = await loadAllRows(async (from, to) => {
    calls.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  });
  assert.equal(result.error, null);
  assert.equal(result.data?.length, 1_205);
  assert.deepEqual(result.data?.[0], { id: 0 });
  assert.deepEqual(result.data?.at(-1), { id: 1_204 });
  assert.deepEqual(calls, [[0, 499], [500, 999], [1_000, 1_499]]);
});

test("stops after a short final page", async () => {
  const calls: number[] = [];
  const result = await loadAllRows(async (from) => {
    calls.push(from);
    return { data: from === 0 ? [1, 2] : [], error: null };
  }, 3);
  assert.deepEqual(result.data, [1, 2]);
  assert.deepEqual(calls, [0]);
});

test("propagates page errors without returning a partial success", async () => {
  const result = await loadAllRows(async (from) => from === 0
    ? { data: [1, 2], error: null }
    : { data: null, error: { message: "permission denied" } }, 2);
  assert.equal(result.data, null);
  assert.deepEqual(result.error, { message: "permission denied" });
});

test("fails closed when a page has null data without an explicit error", async () => {
  const result = await loadAllRows(async (from) => from === 0
    ? { data: [1, 2], error: null }
    : { data: null, error: null }, 2);
  assert.equal(result.data, null);
  assert.deepEqual(result.error, {
    message: "Page returned no data without an explicit error",
  });
});

test("rejects invalid page sizes", async () => {
  await assert.rejects(() => loadAllRows(async () => ({ data: [], error: null }), 0), RangeError);
});

test("indexes related rows by id without changing source order", () => {
  const rows = [{ id: "cargo-a", title: "A" }, { id: "cargo-b", title: "B" }];
  const indexed = indexRowsById(rows);
  assert.equal(indexed.get("cargo-a")?.title, "A");
  assert.equal(indexed.get("cargo-b")?.title, "B");
  assert.equal(indexed.size, 2);
});

test("recognizes only the two known missing-table errors for commission charges", () => {
  assert.equal(isMissingCommissionChargesTable({
    code: "PGRST205",
    message: "Could not find public.commission_charges in schema cache",
  }), true);
  assert.equal(isMissingCommissionChargesTable({
    code: "42P01",
    message: 'relation "public.commission_charges" does not exist',
  }), true);
  assert.equal(isMissingCommissionChargesTable({
    code: "42501",
    message: "permission denied for table commission_charges",
  }), false);
  assert.equal(isMissingCommissionChargesTable({
    code: "PGRST205",
    message: "Could not find public.driver_documents in schema cache",
  }), false);
  assert.equal(isMissingCommissionChargesTable(null), false);
});
