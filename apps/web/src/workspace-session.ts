export async function assertWorkspaceSession(
  expectedUserId: string,
  getAuthenticatedUserId: () => Promise<string | null>
): Promise<void> {
  if (typeof expectedUserId !== "string" || expectedUserId.trim().length === 0) {
    throw new Error("A workspace user identity is required");
  }
  const authenticatedUserId = await getAuthenticatedUserId();
  if (authenticatedUserId !== expectedUserId) {
    throw new Error("The authenticated session changed during the workspace operation");
  }
}

/** Prevent an asynchronous workspace load from committing after a newer load supersedes it. */
export function isWorkspaceRequestCurrent(requestVersion: number, currentVersion: number): boolean {
  return Number.isSafeInteger(requestVersion)
    && requestVersion > 0
    && Number.isSafeInteger(currentVersion)
    && currentVersion > 0
    && requestVersion === currentVersion;
}

/** Revalidate request generation and authenticated identity around a mutation. */
export async function isWorkspaceSessionRequestCurrent(
  requestVersion: number,
  getCurrentVersion: () => number,
  expectedUserId: string,
  getAuthenticatedUserId: () => Promise<string | null>
): Promise<boolean> {
  if (!isWorkspaceRequestCurrent(requestVersion, getCurrentVersion())) return false;
  await assertWorkspaceSession(expectedUserId, getAuthenticatedUserId);
  return isWorkspaceRequestCurrent(requestVersion, getCurrentVersion());
}
