import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateSiteSettingsDto } from './settings.dto';

const validateDto = (payload: Record<string, unknown>) =>
  validate(
    plainToInstance(UpdateSiteSettingsDto, payload, {
      enableImplicitConversion: true,
    }),
  );

describe('UpdateSiteSettingsDto', () => {
  it('accepts valid Monetag settings payload', async () => {
    const errors = await validateDto({
      monetagZone: '12367722',
      monetagCooldownSeconds: 120,
      monetagDelayMs: 1200,
      monetagEnabledInStandalone: false,
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts omitted optional Monetag fields', async () => {
    expect(await validateDto({})).toHaveLength(0);
  });

  it.each([
    ['null zone', { monetagZone: null }],
    ['empty zone', { monetagZone: '' }],
    ['alpha zone', { monetagZone: '123abc' }],
    ['zone > 16 digits', { monetagZone: '12345678901234567' }],
    ['null cooldown', { monetagCooldownSeconds: null }],
    ['empty string cooldown', { monetagCooldownSeconds: '' }],
    ['float cooldown', { monetagCooldownSeconds: 12.5 }],
    ['negative cooldown', { monetagCooldownSeconds: -1 }],
    ['cooldown > 3600', { monetagCooldownSeconds: 3601 }],
    ['null delay', { monetagDelayMs: null }],
    ['empty string delay', { monetagDelayMs: '' }],
    ['float delay', { monetagDelayMs: 100.5 }],
    ['negative delay', { monetagDelayMs: -1 }],
    ['delay > 10000', { monetagDelayMs: 10001 }],
    ['null standalone', { monetagEnabledInStandalone: null }],
    ['string false standalone', { monetagEnabledInStandalone: 'false' }],
    ['string true standalone', { monetagEnabledInStandalone: 'true' }],
  ])('rejects %s', async (_label, payload) => {
    const errors = await validateDto(payload);
    expect(errors.length).toBeGreaterThan(0);
  });
});
