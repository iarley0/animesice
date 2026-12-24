import {
  buildInviteUrl,
  generateRoomSlug,
  signInviteToken,
  verifyInviteToken,
} from './room.utils';

describe('room.utils', () => {
  describe('generateRoomSlug', () => {
    it('gera slug com 8 caracteres (base64url de 6 bytes)', () => {
      const slug = generateRoomSlug();
      expect(slug).toHaveLength(8);
    });

    it('gera slugs únicos em chamadas consecutivas', () => {
      const slugs = new Set(
        Array.from({ length: 100 }, () => generateRoomSlug()),
      );
      expect(slugs.size).toBe(100);
    });

    it('contém apenas caracteres base64url ([a-zA-Z0-9_-])', () => {
      for (let i = 0; i < 50; i++) {
        const slug = generateRoomSlug();
        expect(slug).toMatch(/^[a-zA-Z0-9_-]+$/);
      }
    });
  });

  describe('invite tokens', () => {
    const secret = 'super-secret-room-invite-key-for-tests';

    it('assina e valida um token vigente', () => {
      const now = Date.now();
      const token = signInviteToken(
        { roomId: 'r1', slug: 'sala-1', ver: 2, exp: now + 60_000 },
        secret,
      );
      expect(verifyInviteToken(token, secret, now)).toEqual({
        roomId: 'r1',
        slug: 'sala-1',
        ver: 2,
        exp: now + 60_000,
      });
    });

    it('rejeita token expirado, adulterado ou com segredo diferente', () => {
      const now = Date.now();
      const expired = signInviteToken(
        { roomId: 'r1', slug: 'sala-1', ver: 1, exp: now - 1 },
        secret,
      );
      expect(verifyInviteToken(expired, secret, now)).toBeNull();

      const valid = signInviteToken(
        { roomId: 'r1', slug: 'sala-1', ver: 1, exp: now + 60_000 },
        secret,
      );
      expect(verifyInviteToken(valid, 'wrong-secret', now)).toBeNull();
      expect(verifyInviteToken(`${valid}x`, secret, now)).toBeNull();
      expect(verifyInviteToken('malformed', secret, now)).toBeNull();
    });

    it('monta inviteUrl relativa segura com query param', () => {
      expect(buildInviteUrl('abc', 'tok.sig')).toBe('/sala/abc?invite=tok.sig');
    });
  });
});
