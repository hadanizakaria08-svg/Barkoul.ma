import test from "node:test";
import assert from "node:assert/strict";
import { resolveSupabaseConfig } from "./supabase-config.ts";

test("uses explicitly supplied Supabase environment values", () => {
  assert.deepEqual(
    resolveSupabaseConfig(
      { VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_ANON_KEY: "public-key" },
      "preview.example.com"
    ),
    { url: "https://example.supabase.co", anonKey: "public-key", source: "environment" }
  );
});

test("uses the isolated test project on Cloudflare branch previews", () => {
  const config = resolveSupabaseConfig({}, "a35957d2.barkoul-ma-3ik.pages.dev");
  assert.equal(config?.url, "https://ptgoviwthscwmefcfmqx.supabase.co");
  assert.equal(config?.source, "isolated-preview");
  assert.ok(config?.anonKey.startsWith("sb_publishable_"));
});

test("never falls back to a project on the production or an unknown domain", () => {
  assert.equal(resolveSupabaseConfig({}, "barkoul.ma"), null);
  assert.equal(resolveSupabaseConfig({}, "hadanizakaria08-svg.github.io"), null);
  assert.equal(resolveSupabaseConfig({}, "preview.other.pages.dev"), null);
  assert.equal(resolveSupabaseConfig({}, ""), null);
});
