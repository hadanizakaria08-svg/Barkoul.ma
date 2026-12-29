import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertWorkspaceSession, isWorkspaceRequestCurrent } from "./workspace-session";

describe("workspace session binding", () => {
  it("allows an operation preflight for the expected authenticated user", async () => {
    await assertWorkspaceSession("owner-a", async () => "owner-a");
  });

  it("rejects a different authenticated user", async () => {
    await assert.rejects(
      assertWorkspaceSession("owner-a", async () => "driver-b"),
      /session changed/
    );
  });

  it("fails closed when the session is absent", async () => {
    await assert.rejects(
      assertWorkspaceSession("owner-a", async () => null),
      /session changed/
    );
  });

  it("rejects a missing expected identity without querying the session", async () => {
    let queried = false;
    await assert.rejects(
      assertWorkspaceSession("  ", async () => { queried = true; return null; }),
      /identity is required/
    );
    assert.equal(queried, false);
  });

  it("preserves authentication lookup errors", async () => {
    await assert.rejects(
      assertWorkspaceSession("owner-a", async () => { throw new Error("auth unavailable"); }),
      /auth unavailable/
    );
  });
});


describe("workspace request generation guard", () => {
  it("accepts only the latest positive safe-integer request generation", () => {
    assert.equal(isWorkspaceRequestCurrent(3, 3), true);
    assert.equal(isWorkspaceRequestCurrent(2, 3), false);
    assert.equal(isWorkspaceRequestCurrent(3, 4), false);
    for (const invalid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity]) {
      assert.equal(isWorkspaceRequestCurrent(invalid, invalid), false);
    }
  });
});

describe("workspace mutation session guard", () => {
  it("skips authentication lookup when the request is already stale", async () => {
    let queried = false;
    const { isWorkspaceSessionRequestCurrent } = await import("./workspace-session");
    const current = await isWorkspaceSessionRequestCurrent(2, () => 3, "owner-a", async () => {
      queried = true;
      return "owner-a";
    });
    assert.equal(current, false);
    assert.equal(queried, false);
  });

  it("rejects a request superseded while authentication is being checked", async () => {
    let generation = 4;
    const { isWorkspaceSessionRequestCurrent } = await import("./workspace-session");
    const current = await isWorkspaceSessionRequestCurrent(4, () => generation, "owner-a", async () => {
      generation = 5;
      return "owner-a";
    });
    assert.equal(current, false);
  });

  it("allows a current request only for the expected authenticated user", async () => {
    const { isWorkspaceSessionRequestCurrent } = await import("./workspace-session");
    assert.equal(await isWorkspaceSessionRequestCurrent(7, () => 7, "owner-a", async () => "owner-a"), true);
    await assert.rejects(
      isWorkspaceSessionRequestCurrent(7, 7, "owner-a", async () => "driver-b"),
      /session changed/
    );
  });
});
