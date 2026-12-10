export type SupabaseEnvironment = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  source: "environment" | "owner-preview" | "isolated-preview";
};

const OWNER_PREVIEW_HOST = "fix-admin-preview-console-au.barkoul-ma-3ik.pages.dev";
const OWNER_PREVIEW_SUPABASE_URL = "https://ajvpinnumhazuyziphwn.supabase.co";
const OWNER_PREVIEW_PUBLISHABLE_KEY = "sb_publishable_kuEvoxEh2a0AAt8IMS5CWg_5oEO6gKn";
const TEST_SUPABASE_URL = "https://ptgoviwthscwmefcfmqx.supabase.co";
const TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nyih1mruuMGMaHBSCuigg_lQ0ofmpW";

export function resolveSupabaseConfig(
  environment: SupabaseEnvironment,
  hostname = ""
): SupabaseConfig | null {
  // The dedicated owner preview authenticates against the original production
  // identity. The application restricts this hostname to the owner console,
  // rejects non-owner sign-ins, and disables every write operation.
  if (
    hostname === OWNER_PREVIEW_HOST
  ) {
    return {
      url: OWNER_PREVIEW_SUPABASE_URL,
      anonKey: OWNER_PREVIEW_PUBLISHABLE_KEY,
      source: "owner-preview"
    };
  }

  // All other Cloudflare branch previews remain isolated from production.
  if (
    hostname.endsWith(".barkoul-ma-3ik.pages.dev") &&
    hostname !== "barkoul-ma-3ik.pages.dev"
  ) {
    return {
      url: TEST_SUPABASE_URL,
      anonKey: TEST_SUPABASE_PUBLISHABLE_KEY,
      source: "isolated-preview"
    };
  }

  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && anonKey) return { url, anonKey, source: "environment" };

  // Unknown/custom domains fail closed when explicit configuration is absent.
  return null;
}
