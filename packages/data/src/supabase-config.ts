export type SupabaseEnvironment = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  source: "environment" | "isolated-preview";
};

const PREVIEW_HOST_SUFFIX = ".barkoul-ma-3ik.pages.dev";
const TEST_SUPABASE_URL = "https://ptgoviwthscwmefcfmqx.supabase.co";
const TEST_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_nyihg1mruuMGMaHBSCuigg_lQ0ofmpW";

export function resolveSupabaseConfig(
  environment: SupabaseEnvironment,
  hostname = ""
): SupabaseConfig | null {
  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();

  if (url && anonKey) return { url, anonKey, source: "environment" };

  // Cloudflare branch previews use an isolated, empty test project only.
  // Never fall back to production credentials on an unknown or custom domain.
  if (
    hostname.endsWith(PREVIEW_HOST_SUFFIX) &&
    hostname !== PREVIEW_HOST_SUFFIX.slice(1)
  ) {
    return {
      url: TEST_SUPABASE_URL,
      anonKey: TEST_SUPABASE_PUBLISHABLE_KEY,
      source: "isolated-preview"
    };
  }

  return null;
}
