import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const DEFAULT_INVITE_TTL_HOURS = 24;
export const MAX_INVITE_TTL_HOURS = 168;

export interface RoomInvitePayload {
  roomId: string;
  slug: string;
  ver: number;
  exp: number;
}

export function generateRoomSlug(): string {
  return randomBytes(6).toString('base64url').slice(0, 10);
}

export function signInviteToken(
  payload: RoomInvitePayload,
  secret: string,
): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const signature = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifyInviteToken(
  token: string,
  secret: string,
  now = Date.now(),
): RoomInvitePayload | null {
  if (!token || typeof token !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<RoomInvitePayload>;

    if (
      typeof parsed.roomId !== 'string' ||
      typeof parsed.slug !== 'string' ||
      typeof parsed.ver !== 'number' ||
      !Number.isInteger(parsed.ver) ||
      typeof parsed.exp !== 'number' ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }

    if (parsed.exp <= now) return null;

    return {
      roomId: parsed.roomId,
      slug: parsed.slug,
      ver: parsed.ver,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildInviteUrl(slug: string, token: string): string {
  return `/sala/${encodeURIComponent(slug)}?invite=${encodeURIComponent(token)}`;
}
