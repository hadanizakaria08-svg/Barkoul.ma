import test from "node:test";
import assert from "node:assert/strict";
import { resolveSupabaseConfig } from "./supabase-config.ts";

test("uses explicitly supplied Supabase environment values on configured non-preview domains", () => {
  assert.deepEqual(
    resolveSupabaseConfig(
      { VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_ANON_KEY: "public-key" },
      "preview.example.com"
    ),
    { url: "https://example.supabase.co", anonKey: "public-key", source: "environment" }
  );
});

test("uses the original production project only on the dedicated owner preview host", () => {
  const config = resolveSupabaseConfig({}, "fix-admin-preview-console-au.barkoul-ma-3ik.pages.dev");
  assert.equal(config?.url, "https://ajvpinnumhazuyziphwn.supabase.co");
  assert.equal(config?.source, "owner-preview");
  assert.ok(config?.anonKey.startsWith("sb_publishable_"));
});

test("keeps all other Cloudflare branch previews isolated even if production variables are injected", () => {
  const config = resolveSupabaseConfig(
    { VITE_SUPABASE_URL: "https://production.supabase.co", VITE_SUPABASE_ANON_KEY: "production-public-key" },
    "preview-full-barkoul-admin-2.barkoul-ma-3ik.pages.dev"
  );
  assert.equal(config?.url, "https://ptgoviwthscwmefcfmqx.supabase.co");
  assert.equal(config?.source, "isolated-preview");
});

test("never falls back to a project on the production or an unknown domain", () => {
  assert.equal(resolveSupabaseConfig({}, "barkoul.ma"), null);
  assert.equal(resolveSupabaseConfig({}, "hadanizakaria08-svg.github.io"), null);
  assert.equal(resolveSupabaseConfig({}, "preview.other.pages.dev"), null);
  assert.equal(resolveSupabaseConfig({}, ""), null);
});
