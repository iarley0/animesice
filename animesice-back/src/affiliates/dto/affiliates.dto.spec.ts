import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AffiliatePlacement, AffiliateProvider } from '@prisma/client';
import {
  CreateAffiliateOfferDto,
  PublicAffiliateQueryDto,
} from './affiliates.dto';

describe('Affiliates DTOs', () => {
  it('accepts valid HTTPS affiliate offer', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: 'Mangá Frieren Vol. 1',
      url: 'https://www.amazon.com.br/dp/B0EXAMPLE',
      imageUrl: 'https://m.media-amazon.com/images/I/test.jpg',
      provider: AffiliateProvider.AMAZON,
      placement: AffiliatePlacement.ANIME_DETAIL,
      active: true,
      priority: 10,
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects non-HTTPS offer url', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: 'Oferta inválida',
      url: 'http://example.com/item',
      provider: AffiliateProvider.SHOPEE,
      placement: AffiliatePlacement.GLOBAL,
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('clamps/rejects public limit above 4', async () => {
    const dto = plainToInstance(PublicAffiliateQueryDto, { limit: '5' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
