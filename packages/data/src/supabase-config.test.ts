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

test("uses only the isolated test project on Cloudflare branch previews", () => {
  const config = resolveSupabaseConfig({}, "a35957d2.barkoul-ma-3ik.pages.dev");
  assert.equal(config?.url, "https://ptgoviwthscwmefcfmqx.supabase.co");
  assert.equal(config?.source, "isolated-preview");
  assert.ok(config?.anonKey.startsWith("sb_publishable_"));
});

test("preview host overrides even accidentally injected production environment variables", () => {
  const config = resolveSupabaseConfig(
    { VITE_SUPABASE_URL: "https://production.supabase.co", VITE_SUPABASE_ANON_KEY: "production-public-key" },
    "preview-full-barkoul-admin-2.barkoul-ma-3ik.pages.dev"
  );
  assert.equal(config?.url, "https://ptgoviwthscwmefcfmqx.supabase.co");
  assert.equal(config?.source, "isolated-preview");
});

test("uses the real production project on canonical production domains when build variables are absent", () => {
  for (const hostname of ["barkoul.ma", "www.barkoul.ma", "barkoul-ma.pages.dev"]) {
    const config = resolveSupabaseConfig({}, hostname);
    assert.equal(config?.url, "https://ajvpinnumhazuyziphwn.supabase.co");
    assert.equal(config?.source, "production-fallback");
    assert.ok(config?.anonKey.startsWith("sb_publishable_"));
  }
});

test("canonical production domains ignore stale or incorrect environment configuration", () => {
  for (const hostname of ["barkoul.ma", "www.barkoul.ma", "barkoul-ma.pages.dev"]) {
    const config = resolveSupabaseConfig(
      { VITE_SUPABASE_URL: "https://wrong-preview.supabase.co", VITE_SUPABASE_ANON_KEY: "wrong-public-key" },
      hostname
    );
    assert.equal(config?.url, "https://ajvpinnumhazuyziphwn.supabase.co");
    assert.equal(config?.source, "production-fallback");
  }
});

test("never falls back to production on arbitrary preview or unknown domains", () => {
  assert.equal(resolveSupabaseConfig({}, "hadanizakaria08-svg.github.io"), null);
  assert.equal(resolveSupabaseConfig({}, "preview.other.pages.dev"), null);
  assert.equal(resolveSupabaseConfig({}, "random.barkoul-ma-3ik.pages.dev")?.source, "isolated-preview");
  assert.equal(resolveSupabaseConfig({}, ""), null);
});
