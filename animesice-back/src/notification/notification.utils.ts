const SAFE_INTERNAL_PATH_RE = /^\/(?!\/)[^\s\\]*$/;

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function sanitizeInternalTargetUrl(
  url: string | null | undefined,
  fallback = '/notificacoes',
): string {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  // Reject control characters and non-internal schemes/protocol-relative URLs.
  if (hasControlChar(trimmed) || !SAFE_INTERNAL_PATH_RE.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function buildNotificationGroupKey(type: string): string {
  const normalized = typeof type === 'string' ? type.trim().toUpperCase() : '';
  return normalized || 'SYSTEM';
}

export function resolveNotificationTargetUrl(notification: {
  type: string;
  actorId?: string | null;
  linkUrl?: string | null;
}): string {
  if (notification.type === 'NEW_FOLLOW' && notification.actorId) {
    return sanitizeInternalTargetUrl(
      `/usuarios/${encodeURIComponent(notification.actorId)}`,
    );
  }
  return sanitizeInternalTargetUrl(notification.linkUrl, '/notificacoes');
}
