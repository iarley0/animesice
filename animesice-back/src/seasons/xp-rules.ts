import { VipAvatarFrame, VipNameStyle } from '@/vip/vip.entitlement';

export type XpCategory = 'CATALOG' | 'SOCIAL' | 'CURATION' | 'COMMUNITY';

export type XpAction =
  | 'Rating'
  | 'UserAnimeList'
  | 'Comment'
  | 'CommunityList'
  | 'CommunityListLike'
  | 'AnimeRequestVote'
  | 'AnimeRequestApproved';

export type SeasonTier = 'Cristal' | 'Safira' | 'Aurora' | 'Lendário';

export interface XpActionRule {
  action: XpAction;
  category: XpCategory;
  label: string;
  description: string;
  points: number;
  dailyActionCap: number;
  dedupeKey: string;
}

export const XP_CATEGORY_DAILY_CAPS: Readonly<Record<XpCategory, number>> = {
  CATALOG: 100,
  SOCIAL: 40,
  CURATION: 40,
  COMMUNITY: 30,
};

export const XP_ACTION_RULES: Readonly<Record<XpAction, XpActionRule>> = {
  Rating: {
    action: 'Rating',
    category: 'CATALOG',
    label: 'Avaliar um anime',
    description: 'Primeira avaliação registrada para um anime.',
    points: 5,
    dailyActionCap: 10,
    dedupeKey: 'userId:Rating:animeId',
  },
  UserAnimeList: {
    action: 'UserAnimeList',
    category: 'CATALOG',
    label: 'Concluir um anime',
    description: 'Marcar um anime como concluído na sua lista.',
    points: 20,
    dailyActionCap: 3,
    dedupeKey: 'userId:UserAnimeList:animeId',
  },
  Comment: {
    action: 'Comment',
    category: 'SOCIAL',
    label: 'Comentar com qualidade',
    description: 'Comentário visível com pelo menos 40 caracteres.',
    points: 4,
    dailyActionCap: 5,
    dedupeKey: 'userId:Comment:normalizedContentHash',
  },
  CommunityList: {
    action: 'CommunityList',
    category: 'CURATION',
    label: 'Publicar uma lista',
    description: 'Publicar uma lista pública da comunidade.',
    points: 10,
    dailyActionCap: 2,
    dedupeKey: 'userId:CommunityList:normalizedTitle',
  },
  CommunityListLike: {
    action: 'CommunityListLike',
    category: 'CURATION',
    label: 'Receber curtida em lista',
    description: 'Receber curtida única de outro usuário em uma lista pública.',
    points: 3,
    dailyActionCap: 10,
    dedupeKey: 'ownerId:CommunityListLike:listId:likerId',
  },
  AnimeRequestVote: {
    action: 'AnimeRequestVote',
    category: 'COMMUNITY',
    label: 'Votar em pedido de anime',
    description: 'Votar em um pedido criado por outro usuário.',
    points: 2,
    dailyActionCap: 5,
    dedupeKey: 'userId:AnimeRequestVote:requestId',
  },
  AnimeRequestApproved: {
    action: 'AnimeRequestApproved',
    category: 'COMMUNITY',
    label: 'Ter pedido de anime atendido',
    description: 'Quando um pedido de anime enviado é concluído ou resolvido.',
    points: 15,
    dailyActionCap: 2,
    dedupeKey: 'userId:AnimeRequestApproved:requestId',
  },
};

export const XP_TIERS: readonly {
  tier: SeasonTier;
  minXp: number;
  cosmeticStyle: VipNameStyle | null;
  cosmeticFrame: VipAvatarFrame | null;
}[] = [
  { tier: 'Cristal', minXp: 0, cosmeticStyle: null, cosmeticFrame: 'crystal' },
  {
    tier: 'Safira',
    minXp: 200,
    cosmeticStyle: 'ice-glow',
    cosmeticFrame: 'neon-ice',
  },
  {
    tier: 'Aurora',
    minXp: 500,
    cosmeticStyle: 'aurora',
    cosmeticFrame: 'gold-ring',
  },
  {
    tier: 'Lendário',
    minXp: 1100,
    cosmeticStyle: 'prism',
    cosmeticFrame: 'eclipse',
  },
];

export function isEligibleXpAction(action: string): action is XpAction {
  return Object.prototype.hasOwnProperty.call(XP_ACTION_RULES, action);
}

export function getSeasonLevel(xp: number): number {
  return 1 + Math.floor(Math.max(0, xp) / 100);
}

export function getSeasonTier(xp: number): SeasonTier {
  if (xp >= 1100) return 'Lendário';
  if (xp >= 500) return 'Aurora';
  if (xp >= 200) return 'Safira';
  return 'Cristal';
}

export function getTierCosmetics(tier: SeasonTier): {
  cosmeticStyle: VipNameStyle | null;
  cosmeticFrame: VipAvatarFrame | null;
} {
  const match = XP_TIERS.find((t) => t.tier === tier);
  return {
    cosmeticStyle: match?.cosmeticStyle ?? null,
    cosmeticFrame: match?.cosmeticFrame ?? null,
  };
}

export function getQuarterCode(date: Date): string {
  return `${date.getUTCFullYear()}-T${1 + Math.floor(date.getUTCMonth() / 3)}`;
}

export function getQuarterBounds(code: string): {
  startsAt: Date;
  endsAt: Date;
} {
  const match = /^(20\d\d)-T([1-4])$/.exec(code);
  if (!match) {
    throw new Error(`Invalid season quarter code: ${code}`);
  }
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  const startMonth = (quarter - 1) * 3;
  return {
    startsAt: new Date(Date.UTC(year, startMonth, 1, 0, 0, 0, 0)),
    endsAt: new Date(Date.UTC(year, startMonth + 3, 1, 0, 0, 0, 0)),
  };
}

export function getNextQuarterCode(code: string): string {
  const match = /^(20\d\d)-T([1-4])$/.exec(code);
  if (!match) {
    return getQuarterCode(new Date());
  }
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  return quarter === 4 ? `${year + 1}-T1` : `${year}-T${quarter + 1}`;
}

export function getUtcDayBounds(now: Date): {
  startOfDay: Date;
  endOfDay: Date;
} {
  const startOfDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const endOfDay = new Date(startOfDay.getTime() + 86_400_000);
  return { startOfDay, endOfDay };
}
