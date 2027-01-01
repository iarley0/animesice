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
  it('accepts valid site settings payload', async () => {
    const errors = await validateDto({
      siteName: 'AnimeSice',
      siteDescription: 'Catalogo',
      registrationOpen: true,
      maintenanceMode: false,
      exoclickPrerollEnabled: true,
      exoclickPrerollMobileEnabled: false,
      exoclickPrerollVastUrl: 'https://s.magsrv.com/v1/vast.php?idz=6157422',
      exoclickPrerollSkipAfterSec: 5,
      exoclickPrerollTimeoutMs: 2500,
      exoclickPrerollCooldownMin: 30,
      exoclickPopunderDesktopEnabled: true,
      monetagEnabled: false,
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts empty payload', async () => {
    expect(await validateDto({})).toHaveLength(0);
  });

  it('rejects non-https or invalid VAST URL', async () => {
    const httpErrors = await validateDto({
      exoclickPrerollVastUrl: 'http://s.magsrv.com/v1/vast.php?idz=6157422',
    });
    expect(httpErrors.length).toBeGreaterThan(0);

    const invalidErrors = await validateDto({
      exoclickPrerollVastUrl: 'not-a-url',
    });
    expect(invalidErrors.length).toBeGreaterThan(0);
  });

  it('rejects out-of-range or non-integer numeric settings', async () => {
    expect(
      (await validateDto({ exoclickPrerollSkipAfterSec: -1 })).length,
    ).toBeGreaterThan(0);
    expect(
      (await validateDto({ exoclickPrerollSkipAfterSec: 61 })).length,
    ).toBeGreaterThan(0);
    expect(
      (await validateDto({ exoclickPrerollSkipAfterSec: 5.5 })).length,
    ).toBeGreaterThan(0);

    expect(
      (await validateDto({ exoclickPrerollTimeoutMs: 499 })).length,
    ).toBeGreaterThan(0);
    expect(
      (await validateDto({ exoclickPrerollTimeoutMs: 15001 })).length,
    ).toBeGreaterThan(0);

    expect(
      (await validateDto({ exoclickPrerollCooldownMin: -1 })).length,
    ).toBeGreaterThan(0);
    expect(
      (await validateDto({ exoclickPrerollCooldownMin: 1441 })).length,
    ).toBeGreaterThan(0);
  });

  it('accepts boundary values for numeric settings', async () => {
    const errors = await validateDto({
      exoclickPrerollSkipAfterSec: 0,
      exoclickPrerollTimeoutMs: 500,
      exoclickPrerollCooldownMin: 0,
    });
    expect(errors).toHaveLength(0);

    const maxErrors = await validateDto({
      exoclickPrerollSkipAfterSec: 60,
      exoclickPrerollTimeoutMs: 15000,
      exoclickPrerollCooldownMin: 1440,
    });
    expect(maxErrors).toHaveLength(0);
  });
});
