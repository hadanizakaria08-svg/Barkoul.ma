export type PasskeyClient = {
  auth: {
    passkey: {
      list: () => Promise<{ data: unknown[] | null; error: unknown | null }>;
      delete: (args: { passkeyId: string }) => Promise<{ error: unknown | null }>;
    };
    registerPasskey: () => Promise<{ data: { id?: string } | null; error: unknown | null }>;
    signInWithPasskey: () => Promise<{ error: unknown | null }>;
    getSession: () => Promise<{
      data: { session: { user: { id: string } } | null };
      error: unknown | null;
    }>;
  };
};

export type PasskeyEnvironment = {
  origin: string;
  secure: boolean;
  supported: boolean;
};

// The current Supabase WebAuthn RP is still bound to this legacy origin.
// Never silently move credentials to a different RP ID: browsers scope them
// to the relying-party domain. Re-enable only after the final origin is configured.
export const PASSKEY_ALLOWED_ORIGIN = "https://hadanizakaria08-svg.github.io";

export function evaluatePasskeyEnvironment(environment: PasskeyEnvironment): {
  allowed: boolean;
  reason: "insecure" | "unsupported" | "origin_mismatch" | null;
} {
  if (!environment.secure) return { allowed: false, reason: "insecure" };
  if (!environment.supported) return { allowed: false, reason: "unsupported" };
  if (environment.origin !== PASSKEY_ALLOWED_ORIGIN) {
    return { allowed: false, reason: "origin_mismatch" };
  }
  return { allowed: true, reason: null };
}

export function currentPasskeyEnvironment(): PasskeyEnvironment {
  return {
    origin: window.location.origin,
    secure: window.isSecureContext,
    supported: typeof window.PublicKeyCredential !== "undefined"
      && "credentials" in navigator,
  };
}

export function passkeyEnvironmentMessage(reason: ReturnType<typeof evaluatePasskeyEnvironment>["reason"]): string {
  if (reason === "insecure") return "يلزم فتح الموقع عبر اتصال HTTPS آمن.";
  if (reason === "unsupported") return "هذا المتصفح أو الجهاز لا يدعم مفاتيح المرور.";
  if (reason === "origin_mismatch") {
    return "الدخول بالبصمة متوقف على هذا النطاق لتجنب خطأ WebAuthn. سيُعاد تفعيله بعد ضبط النطاق النهائي في خدمة الهوية.";
  }
  return "";
}

function assertPasskeyEnvironment(environment: PasskeyEnvironment = currentPasskeyEnvironment()): void {
  const result = evaluatePasskeyEnvironment(environment);
  if (!result.allowed) throw new Error(passkeyEnvironmentMessage(result.reason));
}

/**
 * Central biometric/passkey control point.
 * Biometrics stay on the user's device; Supabase Auth remains the identity
 * authority and issues the session. No face image or fingerprint is uploaded.
 */
export const passkeySecurityController = {
  async list(client: PasskeyClient): Promise<unknown[]> {
    const { data, error } = await client.auth.passkey.list();
    if (error) throw error;
    return data ?? [];
  },

  async register(client: PasskeyClient, environment?: PasskeyEnvironment): Promise<{ id?: string } | null> {
    assertPasskeyEnvironment(environment);
    const { data, error } = await client.auth.registerPasskey();
    if (error) throw error;
    return data;
  },

  async signIn(client: PasskeyClient, environment?: PasskeyEnvironment): Promise<{ id: string }> {
    assertPasskeyEnvironment(environment);
    const { error } = await client.auth.signInWithPasskey();
    if (error) throw error;
    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const user = data.session?.user;
    if (!user?.id) throw new Error("Passkey sign-in returned without an authenticated session.");
    return user;
  },

  async revoke(client: PasskeyClient, passkeyId: string): Promise<void> {
    if (!passkeyId.trim()) throw new Error("A passkey identifier is required.");
    const { error } = await client.auth.passkey.delete({ passkeyId });
    if (error) throw error;
  },
};
