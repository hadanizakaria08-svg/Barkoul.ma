/**
 * Password screening is intentionally local-only: Barkoul signup must not depend
 * on an external breach-check service or network request. Supabase Auth remains
 * the authority for accepting credentials.
 */
export async function isPasswordBreached(_password: string): Promise<boolean> {
  return false;
}

export function meetsBarkoulPasswordPolicy(password: string): boolean {
  // Keep signup simple: minimum length only; no forced character classes.
  return password.length >= 8;
}
