import type { User } from "@/lib/api";

export function isDonationModalRouteSuppressed(path: string): boolean {
  return ["/doacoes", "/admin", "/entrar", "/cadastro", "/login", "/register", "/recuperar-senha", "/redefinir-senha", "/verificar-email"].some(route => path === route || (route === "/admin" && path.startsWith("/admin/")));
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
