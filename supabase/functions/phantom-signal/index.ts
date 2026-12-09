import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://hadanizakaria08-svg.github.io",
  "https://barkoul-ma-3ik.pages.dev",
  "https://feat-rebuild-auth-experience.barkoul-ma-3ik.pages.dev",
  "https://feature-manual-driver-manage.barkoul-ma-3ik.pages.dev",
]);
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const decoys: Record<string, unknown> = {
  "phantom-cargo-ledger": {
    notice: "SYNTHETIC_DECOY_DATA",
    records: [
      { reference: "PH-0001", route: "الدار البيضاء ← طنجة", status: "sample-only" },
      { reference: "PH-0002", route: "مراكش ← أكادير", status: "sample-only" },
    ],
  },
  "phantom-driver-vault": {
    notice: "SYNTHETIC_DECOY_DATA",
    documents: [
      { reference: "DOC-DECOY-01", owner: "وهمي - لا يمثل شخصاً حقيقياً", status: "synthetic" },
    ],
  },
  "phantom-config-keys": {
    notice: "SYNTHETIC_DECOY_DATA",
    keys: ["BARKOUL-DECOY-NOT-A-CREDENTIAL", "PHANTOM-TRAP-NOT-A-SECRET"],
  },
};

function reply(body: unknown, status: number, origin: string | null) {
  const headers = new Headers(corsHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers });
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) return new Response(null, { status: 403 });
    return new Response("ok", { headers: { ...corsHeaders, ...(origin ? { "Access-Control-Allow-Origin": origin } : {}) } });
  }
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return reply({ error: "Origin not allowed" }, 403, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const rateSalt = Deno.env.get("PHANTOM_RATE_SALT");
  if (!supabaseUrl || !serviceRoleKey || !rateSalt) {
    return reply({ error: "Signal receiver unavailable" }, 503, origin);
  }

  const rawLength = Number(req.headers.get("Content-Length") ?? "0");
  if (rawLength > 2048) return reply({ error: "Request too large" }, 413, origin);

  let body: { decoy_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Invalid request" }, 400, origin);
  }
  if (!body || typeof body.decoy_id !== "string" || !Object.hasOwn(decoys, body.decoy_id)) {
    return reply({ error: "Unknown decoy" }, 404, origin);
  }

  // Hash the proxy-provided address immediately; never store the raw address.
  const clientAddress = req.headers.get("cf-connecting-ip")
    ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  const fingerprint = await sha256(clientAddress + ":" + rateSalt);

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: allowed, error: limitError } = await db.rpc("claim_phantom_signal_slot", {
    p_fingerprint_hash: fingerprint,
  });
  if (limitError) {
    console.error("phantom rate-limit check failed", limitError.message);
    return reply({ error: "Signal receiver unavailable" }, 503, origin);
  }
  if (allowed !== true) return reply({ error: "Rate limit exceeded" }, 429, origin);

  const { error: evidenceError } = await db.rpc("append_security_evidence_event", {
    p_event_type: "deception.phantom.access",
    p_event_data: {
      decoy_id: body.decoy_id,
      method: "POST",
      origin: origin ? new URL(origin).host : "non-browser",
      user_agent_family: (req.headers.get("user-agent") ?? "unknown").slice(0, 80),
      source_fingerprint: fingerprint,
    },
    p_actor_id: null,
  });
  if (evidenceError) {
    console.error("phantom evidence append failed", evidenceError.message);
    return reply({ error: "Signal could not be recorded" }, 503, origin);
  }

  // A calm warning response; it does not control, scan, or disable the visitor's device.
  return reply({
    notice: "PHANTOM_FLASH",
    message: "تم رصد الوصول إلى مورد تجريبي غير حقيقي. هذه الصفحة لا تتحكم في جهازك.",
    decoy: decoys[body.decoy_id],
  }, 200, origin);
});
