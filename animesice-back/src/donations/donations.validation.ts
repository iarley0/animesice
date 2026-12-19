import { BadRequestException } from '@nestjs/common';
const LINK_PATTERN =
  /(?:https?:\/\/|www\.|\b(?:discord\.gg|t\.me)\b|\b[a-z0-9-]+\.(?:com|br|net|org|gg|io|xyz|me|app|dev|site|online|blog|tv|cc)\b)/i;
export function sanitizeDonationMessage(value?: string | null): string | null {
  if (value == null) return null;
  const message = value.trim();
  if (!message) return null;
  if (
    message.length > 60 ||
    /[<>]/.test(message) ||
    LINK_PATTERN.test(message)
  ) {
    throw new BadRequestException('Mensagem inválida.');
  }
  return message;
}
