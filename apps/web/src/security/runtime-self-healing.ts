/**
 * Lightweight client-side recovery signals.
 * Never deletes persisted data or treats an unverified response as valid.
 */
export const BARKOUL_REFRESH_EVENT = "barkoul:refresh-data";

export function requestBarkoulRefresh(reason: "online" | "visible" | "network-error" = "visible"): void {
  window.dispatchEvent(new CustomEvent(BARKOUL_REFRESH_EVENT, { detail: { reason } }));
}

export function installRuntimeSelfHealing(): () => void {
  let lastNetworkSignal = 0;
  const onOnline = () => requestBarkoulRefresh("online");
  const onVisibility = () => {
    if (document.visibilityState === "visible") requestBarkoulRefresh("visible");
  };
  const onError = (event: ErrorEvent) => {
    const message = String(event.message || "").toLowerCase();
    if (message.includes("fetch") || message.includes("network") || message.includes("load failed")) {
      const now = Date.now();
      if (now - lastNetworkSignal > 5000) {
        lastNetworkSignal = now;
        requestBarkoulRefresh("network-error");
      }
    }
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason as { message?: string } | undefined;
    const message = String(reason?.message ?? reason ?? "").toLowerCase();
    if (message.includes("fetch") || message.includes("network") || message.includes("load failed")) {
      const now = Date.now();
      if (now - lastNetworkSignal > 5000) {
        lastNetworkSignal = now;
        requestBarkoulRefresh("network-error");
      }
    }
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
