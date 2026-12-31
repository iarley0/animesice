import {
  buildInviteUrl,
  generateRoomSlug,
  normalizeGuestName,
  signGuestToken,
  signInviteToken,
  verifyGuestToken,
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

  describe('guest tokens', () => {
    const secret = 'super-secret-room-invite-key-for-tests';

    it('assina e valida token de convidado vigente', () => {
      const now = Date.now();
      const token = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'g1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'sala-1',
          exp: now + 60_000,
        },
        secret,
      );
      expect(verifyGuestToken(token, secret, now)).toEqual({
        kind: 'room-guest',
        gid: 'g1',
        name: 'Ana',
        roomId: 'r1',
        slug: 'sala-1',
        exp: now + 60_000,
      });
    });

    it('rejeita token de convidado expirado, adulterado ou de outro segredo', () => {
      const now = Date.now();
      const expired = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'g1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'sala-1',
          exp: now - 1,
        },
        secret,
      );
      expect(verifyGuestToken(expired, secret, now)).toBeNull();

      const valid = signGuestToken(
        {
          kind: 'room-guest',
          gid: 'g1',
          name: 'Ana',
          roomId: 'r1',
          slug: 'sala-1',
          exp: now + 60_000,
        },
        secret,
      );
      expect(verifyGuestToken(valid, 'wrong-secret', now)).toBeNull();
      expect(verifyGuestToken(`${valid}x`, secret, now)).toBeNull();
      expect(verifyGuestToken('malformed', secret, now)).toBeNull();
    });

    it('normaliza apelido de convidado', () => {
      expect(normalizeGuestName('  Ana   Silva  ')).toBe('Ana Silva');
      expect(normalizeGuestName('')).toBe('Convidado');
      expect(normalizeGuestName('a'.repeat(50))).toHaveLength(24);
    });
  });
});
