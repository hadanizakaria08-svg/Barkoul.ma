export const ALLOWED_OWNER_DASHBOARD_ORIGINS = new Set([
  "https://hadanizakaria08-svg.github.io",
  "https://barkoul.ma",
  "https://www.barkoul.ma",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
  "http://localhost:5173",
  "http://tauri.localhost",
]);

/** Null Origin is allowed for non-browser callers; it never receives ACAO. */
export function isAllowedOwnerDashboardOrigin(origin: string | null): boolean {
  return origin === null || ALLOWED_OWNER_DASHBOARD_ORIGINS.has(origin);
}

export function ownerDashboardCorsHeaders(origin: string | null): Record<string, string> {
  return {
    ...(origin && ALLOWED_OWNER_DASHBOARD_ORIGINS.has(origin)
      ? { "Access-Control-Allow-Origin": origin }
      : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function ownerDashboardPreflightResponse(origin: string | null): Response {
  if (!isAllowedOwnerDashboardOrigin(origin)) {
    return new Response("Origin not allowed", { status: 403, headers: { "Vary": "Origin" } });
  }
  return new Response(null, { status: 204, headers: ownerDashboardCorsHeaders(origin) });
}

export function ownerDashboardJsonResponse(
  body: unknown,
  status: number,
  origin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...ownerDashboardCorsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}
