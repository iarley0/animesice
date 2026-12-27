import type { User } from "@/lib/api";

export const DONATION_PROMPT_STORAGE_KEY = "animesice_donation_prompt_state";
export const DONATION_PROMPT_SESSION_KEY = "animesice_donation_prompt_shown";
export const DONATION_PROMPT_DEFAULT_DELAY_MS = 12_000;
export const DONATION_PROMPT_DEFAULT_COOLDOWN_MS = 7 * 86_400_000;

const SUPPRESSED_EXACT = new Set([
  "/doacoes",
  "/vip",
  "/admin",
  "/entrar",
  "/cadastro",
  "/login",
  "/register",
  "/recuperar-senha",
  "/redefinir-senha",
  "/verificar-email",
  "/configuracoes",
  "/settings",
]);

const SUPPRESSED_PATTERNS = [
  /^\/admin\/.+/,
  /^\/sala\/.+/,
  /^\/room\/.+/,
  /^\/animes\/[^/]+\/[^/]+/,
  /^\/mangas\/[^/]+\/ler\/[^/]+/,
];

export function isDonationModalRouteSuppressed(path: string): boolean {
  if (SUPPRESSED_EXACT.has(path)) return true;
  return SUPPRESSED_PATTERNS.some((pattern) => pattern.test(path));
}

export function isDonationPromptSuppressedByState(
  raw: string | null,
  now = Date.now(),
): boolean {
  if (raw === "dismissed") return true;
  if (!raw) return false;
  const until = Number(raw);
  return Number.isFinite(until) && until > now;
}

export function resolveDonationPromptDelayMs(
  configuredDelayMs?: number | null,
): number {
  if (
    typeof configuredDelayMs === "number" &&
    Number.isFinite(configuredDelayMs) &&
    configuredDelayMs >= 0
  ) {
    return configuredDelayMs;
  }
  return DONATION_PROMPT_DEFAULT_DELAY_MS;
}

export function resolveDonationPromptCooldownMs(
  snoozeMinutes?: number | null,
): number {
  if (
    typeof snoozeMinutes === "number" &&
    Number.isFinite(snoozeMinutes) &&
    snoozeMinutes >= 0
  ) {
    return snoozeMinutes * 60_000;
  }
  return DONATION_PROMPT_DEFAULT_COOLDOWN_MS;
}

export function isUserSupporterVip(
  user: Pick<User, "isSupporterVip" | "supporterVipUntil"> | null | undefined,
  now = Date.now(),
): boolean {
  if (typeof user?.supporterVipUntil === "string" && user.supporterVipUntil.length > 0) {
    return Date.parse(user.supporterVipUntil) > now;
  }
  return Boolean(user?.isSupporterVip);
}

export function formatBrlCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function parseSuggestedAmountsBrl(input: string): number[] | null {
  const values = input.split(";").map((part) => part.trim());
  if (!values.length || values.some((part) => !part || !/^\d+(?:[,.]\d{1,2})?$/.test(part))) return null;
  const cents = values.map((part) => Math.round(Number(part.replace(",", ".")) * 100));
  return cents.every((value) => Number.isSafeInteger(value) && value > 0) ? cents : null;
}

export function formatSuggestedAmountsBrl(centsList: number[]): string {
  return centsList.map((cents) => (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, "")).join("; ");
}

export function validateDonationMessage(message: string): string | null {
  if (message.length > 60) return "A mensagem deve ter no máximo 60 caracteres.";
  if (/[<>]/.test(message)) return "HTML não é permitido.";
  if (/(?:https?:\/\/|www\.|\b(?:discord\.gg|t\.me)\b|\b[a-z0-9-]+\.(?:com|br|net|org|gg|io|xyz|me|app|dev|site|online|blog|tv|cc)\b)/i.test(message)) return "Links não são permitidos.";
  return null;
}
