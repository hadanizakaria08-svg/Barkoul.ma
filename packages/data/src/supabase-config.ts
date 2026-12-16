export type SupabaseEnvironment = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  source: "environment" | "isolated-preview" | "production-fallback";
};

const PREVIEW_HOST_SUFFIX = ".barkoul-ma-3ik.pages.dev";
const TEST_SUPABASE_URL = "https://ptgoviwthscwmefcfmqx.supabase.co";
const TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nyihg1mruuMGMaHBSCuigg_lQ0ofmpW";

// These are public browser credentials, restricted by Supabase RLS and Auth.
const PRODUCTION_HOSTS = new Set([
  "barkoul.ma",
  "www.barkoul.ma",
  "barkoul-ma.pages.dev"
]);
const PRODUCTION_SUPABASE_URL = "https://ajvpinnumhazuyziphwn.supabase.co";
const PRODUCTION_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_kuEvoxEh2a0AAt8IMS5CWg_5oEO6gKn";

export function resolveSupabaseConfig(
  environment: SupabaseEnvironment,
  hostname = ""
): SupabaseConfig | null {
  const normalizedHost = hostname.trim().toLowerCase();

  // Branch previews ALWAYS use the isolated test project.
  if (
    normalizedHost.endsWith(PREVIEW_HOST_SUFFIX) &&
    normalizedHost !== PREVIEW_HOST_SUFFIX.slice(1)
  ) {
    return {
      url: TEST_SUPABASE_URL,
      anonKey: TEST_SUPABASE_PUBLISHABLE_KEY,
      source: "isolated-preview"
    };
  }

  // Canonical production hosts MUST use production, even if stale or
  // accidentally copied preview environment variables exist in Cloudflare.
  if (PRODUCTION_HOSTS.has(normalizedHost)) {
    return {
      url: PRODUCTION_SUPABASE_URL,
      anonKey: PRODUCTION_SUPABASE_PUBLISHABLE_KEY,
      source: "production-fallback"
    };
  }

  // Explicit configuration is allowed only on non-canonical hosts.
  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && anonKey) return { url, anonKey, source: "environment" };

  // Unknown/custom domains fail closed when explicit configuration is absent.
  return null;
}
