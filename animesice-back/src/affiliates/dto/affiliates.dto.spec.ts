import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AffiliatePlacement, AffiliateProvider } from '@prisma/client';
import {
  AdminAffiliateListQueryDto,
  CreateAffiliateOfferDto,
  PublicAffiliateQueryDto,
} from './affiliates.dto';

describe('Affiliates DTOs', () => {
  it('accepts valid HTTPS affiliate offer', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: '  Mangá Frieren Vol. 1  ',
      subtitle: '  Edição física  ',
      badge: '  Popular  ',
      affiliateUrl: 'https://www.amazon.com.br/dp/B0EXAMPLE',
      imageUrl: 'https://m.media-amazon.com/images/I/test.jpg',
      provider: AffiliateProvider.AMAZON,
      placement: AffiliatePlacement.CATALOG,
      active: true,
      priority: 10,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.title).toBe('Mangá Frieren Vol. 1');
  });

  it('rejects non-HTTPS affiliateUrl and missing imageUrl', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: 'Oferta inválida',
      affiliateUrl: 'http://example.com/item',
      provider: AffiliateProvider.SHOPEE,
      placement: AffiliatePlacement.BOTH,
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects removed providers and placements', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: 'Oferta inválida',
      affiliateUrl: 'https://example.com/item',
      imageUrl: 'https://example.com/img.jpg',
      provider: 'MERCADO_LIVRE',
      placement: 'GLOBAL',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('transforms empty optional strings to null', async () => {
    const dto = plainToInstance(CreateAffiliateOfferDto, {
      title: 'Oferta',
      subtitle: '   ',
      badge: '',
      animeId: '',
      affiliateUrl: 'https://amazon.com.br/dp/1',
      imageUrl: 'https://m.media-amazon.com/1.jpg',
      provider: AffiliateProvider.AMAZON,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.subtitle).toBeNull();
    expect(dto.badge).toBeNull();
    expect(dto.animeId).toBeNull();
  });

  it('rejects public limit above 4', async () => {
    const dto = plainToInstance(PublicAffiliateQueryDto, { limit: '5' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('transforms active query string and validates pageSize/sortBy', async () => {
    const dtoTrue = plainToInstance(AdminAffiliateListQueryDto, {
      active: 'true',
      sortBy: 'clicks',
      pageSize: '25',
    });
    expect(await validate(dtoTrue)).toHaveLength(0);
    expect(dtoTrue.active).toBe(true);
    expect(dtoTrue.pageSize).toBe(25);

    const dtoFalse = plainToInstance(AdminAffiliateListQueryDto, {
      active: 'false',
    });
    expect(dtoFalse.active).toBe(false);

    const dtoInvalid = plainToInstance(AdminAffiliateListQueryDto, {
      sortBy: 'clickCount',
      pageSize: '100',
    });
    expect((await validate(dtoInvalid)).length).toBeGreaterThan(0);
  });
});
