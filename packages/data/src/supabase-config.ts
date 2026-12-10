export type SupabaseEnvironment = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export type SupabaseConfig = {
  url: string;
  anonKey: string;
  source: "environment" | "owner-preview";
};

const PREVIEW_HOST_SUFFIX = ".barkoul-ma-3ik.pages.dev";
const OWNER_PREVIEW_SUPABASE_URL = "https://ajvpinnumhazuyziphwn.supabase.co";
const OWNER_PREVIEW_PUBLISHABLE_KEY = "sb_publishable_kuEvoxEh2a0AAt8IMS5CWg_5oEO6gKn";

export function resolveSupabaseConfig(
  environment: SupabaseEnvironment,
  hostname = ""
): SupabaseConfig | null {
  // The dedicated owner preview authenticates against the original production
  // identity. The application restricts this hostname to the owner console,
  // rejects non-owner sign-ins, and disables every write operation.
  if (
    hostname.endsWith(PREVIEW_HOST_SUFFIX) &&
    hostname !== PREVIEW_HOST_SUFFIX.slice(1)
  ) {
    return {
      url: OWNER_PREVIEW_SUPABASE_URL,
      anonKey: OWNER_PREVIEW_PUBLISHABLE_KEY,
      source: "owner-preview"
    };
  }

  const url = environment.VITE_SUPABASE_URL?.trim();
  const anonKey = environment.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && anonKey) return { url, anonKey, source: "environment" };

  // Unknown/custom domains fail closed when explicit configuration is absent.
  return null;
}
