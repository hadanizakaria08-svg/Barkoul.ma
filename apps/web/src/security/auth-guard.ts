type AuthErrorShape = {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  context?: { status?: unknown; message?: unknown };
  response?: { status?: unknown };
};

const cooldownByEmail = new Map<string, number>();
// Keep a brief client-side debounce only; Supabase remains responsible for its own rate limits.
const DEFAULT_COOLDOWN_MS = 30_000;

function normalizedEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAuthRateLimitError(error: unknown): boolean {
  const value = (error ?? {}) as AuthErrorShape;
  const code = String(value.code ?? "").toLowerCase();
  const message = String(value.message ?? value.context?.message ?? "").toLowerCase();
  const status = Number(value.status ?? value.context?.status ?? value.response?.status ?? 0);
  return status === 429
    || code.includes("rate_limit")
    || code.includes("too_many")
    || message.includes("429")
    || message.includes("rate limit")
    || message.includes("too many requests")
    || message.includes("only request this after");
}

export function startAuthCooldown(email: string, durationMs = DEFAULT_COOLDOWN_MS): number {
  const key = normalizedEmail(email);
  const until = Date.now() + Math.max(DEFAULT_COOLDOWN_MS, durationMs);
  if (key) cooldownByEmail.set(key, until);
  return until;
}

export function getAuthCooldownRemaining(email: string): number {
  const key = normalizedEmail(email);
  if (!key) return 0;
  const until = cooldownByEmail.get(key) ?? 0;
  if (until <= Date.now()) {
    cooldownByEmail.delete(key);
    return 0;
  }
  return until - Date.now();
}

export function clearAuthCooldown(email: string): void {
  const key = normalizedEmail(email);
  if (key) cooldownByEmail.delete(key);
}

export function authErrorMessage(error: unknown): string {
  const value = (error ?? {}) as AuthErrorShape;
  const code = String(value.code ?? "").toLowerCase();
  const message = String(value.message ?? value.context?.message ?? "").toLowerCase();
  const status = Number(value.status ?? value.context?.status ?? value.response?.status ?? 0);

  if (isAuthRateLimitError(error)) return "طلبات كثيرة خلال وقت قصير. انتظر قليلاً قبل المحاولة التالية؛ لن يؤدي تكرار الضغط إلى تسريع الدخول.";
  if (code === "invalid_credentials" || code === "invalid_login_credentials" || message.includes("invalid login credentials")) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (code === "email_not_confirmed") return "أكد بريدك الإلكتروني أولاً من أحدث رسالة وصلتك، ثم سجّل الدخول.";
  if (code === "user_already_exists" || code === "email_exists") return "هذا البريد مسجل بالفعل. اختر تسجيل الدخول بدلاً من إنشاء حساب جديد.";
  if (code === "weak_password" || message.includes("password should be")) return "كلمة المرور لا تستوفي شروط الأمان. استخدم كلمة مرور أقوى.";
  if (message.includes("one-time token not found") || message.includes("email link is invalid") || message.includes("expired")) return "رابط الاستعادة غير صالح أو استُخدم سابقاً. اطلب رابطاً واحداً جديداً وافتح أحدث رسالة فقط.";
  if (status >= 500) return "خدمة الحسابات تواجه عطلاً مؤقتاً. حاول لاحقاً دون تكرار الطلب.";
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("timeout") || message.includes("fetch")) return "تعذر الوصول إلى خدمة الحسابات عبر الشبكة. تحقق من الاتصال ثم حاول مرة واحدة.";
  return "تعذر إتمام العملية. تحقق من البيانات وحاول مجدداً.";
}
