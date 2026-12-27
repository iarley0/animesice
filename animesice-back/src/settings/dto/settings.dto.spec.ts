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
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts empty payload', async () => {
    expect(await validateDto({})).toHaveLength(0);
  });
});
