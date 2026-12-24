import {
  buildNotificationGroupKey,
  resolveNotificationTargetUrl,
  sanitizeInternalTargetUrl,
} from './notification.utils';

describe('notification.utils', () => {
  it('aceita caminhos internos seguros e bloqueia URLs externas ou maliciosas', () => {
    expect(sanitizeInternalTargetUrl('/animes/frieren/1')).toBe(
      '/animes/frieren/1',
    );
    expect(sanitizeInternalTargetUrl('https://evil.example/phish')).toBe(
      '/notificacoes',
    );
    expect(sanitizeInternalTargetUrl('//evil.example')).toBe('/notificacoes');
    expect(sanitizeInternalTargetUrl('javascript:alert(1)')).toBe(
      '/notificacoes',
    );
    expect(sanitizeInternalTargetUrl('/foo\\bar')).toBe('/notificacoes');
    expect(sanitizeInternalTargetUrl('')).toBe('/notificacoes');
  });

  it('normaliza groupKey por tipo', () => {
    expect(buildNotificationGroupKey('new_episode')).toBe('NEW_EPISODE');
    expect(buildNotificationGroupKey('')).toBe('SYSTEM');
  });

  it('resolve targetUrl para NEW_FOLLOW com actorId e sanitiza linkUrl', () => {
    expect(
      resolveNotificationTargetUrl({
        type: 'NEW_FOLLOW',
        actorId: 'alice',
        linkUrl: '/ignored',
      }),
    ).toBe('/usuarios/alice');
    expect(
      resolveNotificationTargetUrl({
        type: 'SYSTEM',
        linkUrl: 'https://evil.example',
      }),
    ).toBe('/notificacoes');
  });
});
