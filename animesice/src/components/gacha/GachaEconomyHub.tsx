"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "@/runtime/image";
import { GachaEssences } from "@/components/gacha/GachaEssences";
import { GachaItemMarket } from "@/components/gacha/GachaItemMarket";
import { ItemRewardPicker } from "@/components/gacha/ItemRewardPicker";
import type { GachaItemAmount } from "@/types";
import Link from "@/runtime/link";
import { api, ApiError, type User } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { GachaItemThumbnail } from "@/components/gacha/cards/GachaItemThumbnail";
import {
  GachaArtworkBay,
  GachaBadge,
  GachaOfferCard,
  GachaOfferGrid,
  GachaPriceTag,
} from "@/components/gacha/cards";
import { BoxReveal, BOX_LABEL } from "@/components/gacha/BoxReveal";
import {
  boxRewardLabel,
  isValidBoxRewardPayload,
  ITEM_KIND_LABEL,
} from "@/lib/gacha-box-reward";
import { Modal } from "@/components/common/Modal";
import { KeyVault } from "@/components/gacha/KeyVault";
import { SearchField } from "@/components/ui/SearchField";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { useToast } from "@/components/common/ToastProvider";
import { GachaTradeHub } from "@/components/gacha/GachaTradeHub";
import { GachaMarketOfferHub } from "@/components/gacha/GachaMarketOfferHub";
import { GachaCosmeticShop } from "@/components/gacha/GachaCosmeticShop";
import { UserProfilePreview } from "@/features/social/identity";
import {
  CardPreview,
  type GachaCardInspection,
} from "@/components/gacha/CardPreview";
import {
  GachaOfferGridSkeleton,
  GachaPanelGridSkeleton,
} from "@/components/gacha/GachaPageSkeleton";
import type {
  GachaBoxTier,
  GachaEconomyInventory,
  GachaEconomyListingItem,
  GachaEconomyOdds,
  GachaItemKind,
  GachaEconomyOffer,
  GachaEconomyOrder,
  GachaMarketMission,
  GachaMarketHistory,
  GachaOwnedSkinCopy,
  GachaPull,
} from "@/types";

type GachaEconomyMode = "market" | "shop";

const BOX_CATEGORY_LABEL: Record<string, string> = {
  CARD: "Carta",
  CARD_BACK: "Verso de carta",
  CRYSTAL: "Cristais",
  ITEM: "Itens",
  ESSENCE: "Essências",
  KEY: "Chave",
  KEY_PREMIUM_BOX: "Caixa premium + chave",
  KEY_RARE_BOX: "Caixa rara + chave",
  RARE_BOX: "Caixa rara",
  SKIN: "Skin",
  SPIN_RESET: "Reset de giro",
};

function formatChance(probability: number) {
  const percentage = probability * 100;
  const formatted =
    percentage > 0 && percentage < 0.01
      ? "<0,01"
      : percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return `${formatted}%`;
}

function itemDropProbabilities(odds: GachaEconomyOdds, tier: GachaBoxTier) {
  const itemWeights = odds.itemKindWeights?.[tier];
  const quantities = odds.itemQtyPerQuality;
  if (!itemWeights || !quantities) return null;

  const categories = odds.categories[tier] ?? {};
  const qualities = odds.qualities[tier] ?? {};
  const categoryTotal = Object.values(categories).reduce(
    (sum, value) => sum + value,
    0,
  );
  const kindTotal = Object.values(itemWeights).reduce(
    (sum, value) => sum + value,
    0,
  );
  const qualityTotal = Object.values(qualities).reduce(
    (sum, value) => sum + value,
    0,
  );
  if (categoryTotal <= 0 || kindTotal <= 0 || qualityTotal <= 0) return null;

  const itemChance = (categories.ITEM ?? 0) / categoryTotal;
  return Object.entries(itemWeights).flatMap(([kind, weight]) => {
    if (weight <= 0) return [];
    const quantitiesByAmount = new Map<number, number>();
    for (const [quality, qualityWeight] of Object.entries(qualities)) {
      const amount =
        kind === "PROTECAO" || kind === "EXTRATOR_FOIL"
          ? 1
          : (quantities[quality] ?? 0);
      if (qualityWeight <= 0 || amount <= 0) continue;
      quantitiesByAmount.set(
        amount,
        (quantitiesByAmount.get(amount) ?? 0) +
          itemChance * (weight / kindTotal) * (qualityWeight / qualityTotal),
      );
    }
    return [...quantitiesByAmount].map(([amount, probability]) => ({
      kind: kind as GachaItemKind,
      amount,
      probability,
    }));
  });
}

const BOX_FIELD: Record<
  GachaBoxTier,
  "commonBoxes" | "rareBoxes" | "premiumBoxes"
> = {
  COMMON: "commonBoxes",
  RARE: "rareBoxes",
  PREMIUM: "premiumBoxes",
};

function itemName(listing: GachaEconomyListingItem): string {
  if (listing.itemType === "CARD" && listing.item.card?.imageHidden)
    return "Carta misteriosa";
  return (
    listing.item.name ??
    listing.item.card?.name ??
    (listing.itemType === "CARD" ? "Carta" : "Skin")
  );
}

function listingInspection(
  listing: GachaEconomyListingItem,
): GachaCardInspection {
  return {
    card: {
      id: listing.item.card?.id ?? listing.item.cardId ?? listing.item.id,
      name: itemName(listing),
      image: listing.item.card?.image ?? listing.item.image ?? null,
      imageHidden: listing.item.card?.imageHidden,
      rarity: listing.item.rarity ?? listing.item.card?.rarity ?? "COMUM",
      animeTitle:
        listing.item.animeTitle ?? listing.item.card?.animeTitle ?? null,
    },
    price: listing.price,
    foil: listing.item.foil,
    condition: listing.item.condition,
    edition: listing.item.edition,
  };
}

function shopInspection(offer: GachaEconomyOffer): GachaCardInspection | null {
  if (offer.itemType !== "CARD" || !offer.card) return null;
  return {
    card: {
      id: offer.card.id,
      name: offer.card.imageHidden ? "Carta misteriosa" : offer.card.name,
      image: offer.card.image ?? null,
      imageHidden: offer.card.imageHidden,
      rarity: offer.card.rarity ?? "COMUM",
      animeTitle: offer.card.animeTitle,
    },
    price: offer.price,
  };
}

function timeLeft(expiresAt: string): string {
  const hours = Math.ceil(
    (new Date(expiresAt).getTime() - Date.now()) / 3_600_000,
  );
  if (hours <= 0) {
    return new Date(expiresAt).getTime() > Date.now() ? "<1 h" : "Expirado";
  }
  return hours >= 24 ? `${Math.ceil(hours / 24)} dias` : `${hours} h`;
}

function timeUntilReset(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(
    parts.find((part) => part.type === "minute")?.value ?? 0,
  );
  const minutes = 24 * 60 - hour * 60 - minute;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}min`;
}

const MARKET_ACCOUNT_AGE_DAYS = 7;

function getMarketAccountAgeMs(): number {
  return MARKET_ACCOUNT_AGE_DAYS * 24 * 60 * 60 * 1000;
}

function canUseMarket(user: User | null, now: number, ageMs: number): boolean {
  return (
    !!user?.isVerified &&
    now - new Date(user.createdAt).getTime() >= ageMs
  );
}

export function GachaEconomyHub({ mode }: { mode: GachaEconomyMode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [inventory, setInventory] = useState<GachaEconomyInventory | null>(
    null,
  );
  const [cards, setCards] = useState<GachaEconomyListingItem[]>([]);
  const [skins, setSkins] = useState<GachaEconomyListingItem[]>([]);
  const [cardTotal, setCardTotal] = useState(0);
  const [skinTotal, setSkinTotal] = useState(0);
  const [cardPage, setCardPage] = useState(1);
  const [skinPage, setSkinPage] = useState(1);
  const [mine, setMine] = useState<GachaEconomyListingItem[]>([]);
  const [orders, setOrders] = useState<GachaEconomyOrder[]>([]);
  const [offers, setOffers] = useState<GachaEconomyOffer[]>([]);
  const [ownedCards, setOwnedCards] = useState<GachaPull[]>([]);
  const [ownedCardPage, setOwnedCardPage] = useState(1);
  const [ownedCardTotalPages, setOwnedCardTotalPages] = useState(1);
  const [ownedCardTotal, setOwnedCardTotal] = useState(0);
  const [ownedCardResultKey, setOwnedCardResultKey] = useState("");
  const [ownedCardLoadErrorKey, setOwnedCardLoadErrorKey] = useState("");
  const [ownedCardRetry, setOwnedCardRetry] = useState(0);
  const [cardCopySearchDebounced, setCardCopySearchDebounced] = useState("");
  const [selectedCardCopy, setSelectedCardCopy] = useState<GachaPull | null>(
    null,
  );
  const [ownedSkins, setOwnedSkins] = useState<GachaOwnedSkinCopy[]>([]);
  const [mission, setMission] = useState<GachaMarketMission | null>(null);
  const [odds, setOdds] = useState<GachaEconomyOdds | null>(null);
  const [history, setHistory] = useState<{
    name: string;
    data: GachaMarketHistory;
  } | null>(null);
  const [openedBox, setOpenedBox] = useState<{
    // Cada abertura é uma montagem nova: sem isso o estado interno do
    // diálogo (filme já finalizado, arte que falhou) vazaria para a
    // próxima caixa e a segunda abriria sem animação.
    seq: number;
    reward: Record<string, unknown> | null;
    tier: GachaBoxTier;
    error: string;
    visible: boolean;
  } | null>(null);
  const [refreshedBoxInventory, setRefreshedBoxInventory] = useState<{
    seq: number;
    inventory: GachaEconomyInventory;
  } | null>(null);
  const openingRequest = useRef(false);
  const buyAndOpenLockRef = useRef(false);
  const mountedRef = useRef(true);
  const revealSeq = useRef(0);
  const refreshSeq = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [orderTarget, setOrderTarget] =
    useState<GachaEconomyListingItem | null>(null);
  const [orderPrice, setOrderPrice] = useState("");
  const [offerTarget, setOfferTarget] =
    useState<GachaEconomyListingItem | null>(null);
  const [offerItems, setOfferItems] = useState<GachaItemAmount[]>([]);
  const [offerCrystals, setOfferCrystals] = useState("");
  const [offerCardIds, setOfferCardIds] = useState<string[]>([]);
  const [offerCardCopies, setOfferCardCopies] = useState<GachaPull[]>([]);
  const [offerRefreshKey, setOfferRefreshKey] = useState(0);
  const [cardCopyId, setCardCopyId] = useState("");
  const [cardCopySearch, setCardCopySearch] = useState("");
  const [cardPrice, setCardPrice] = useState("");
  const [skinCopyId, setSkinCopyId] = useState("");
  const [skinCopySearch, setSkinCopySearch] = useState("");
  const [skinPrice, setSkinPrice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [listingError, setListingError] = useState("");
  const [purchase, setPurchase] = useState<{
    name: string;
    price: number;
    run: () => Promise<boolean>;
  } | null>(null);
  const [cardInspection, setCardInspection] =
    useState<GachaCardInspection | null>(null);
  const [resetCountdown, setResetCountdown] = useState(timeUntilReset);
  const [marketClock, setMarketClock] = useState(0);
  const marketReady = mode === "market" && canUseMarket(user, marketClock, getMarketAccountAgeMs());
  const accountEligibleAt = user
    ? new Date(new Date(user.createdAt).getTime() + getMarketAccountAgeMs())
    : null;
  const accountAgeReady =
    !!accountEligibleAt && marketClock >= accountEligibleAt.getTime();
  const filteredCardCopies = ownedCards;
  const ownedCardQueryKey = `${user?.id ?? ""}:${ownedCardPage}:${cardCopySearchDebounced}:${ownedCardRetry}`;
  const visibleOwnedCards =
    ownedCardResultKey === ownedCardQueryKey &&
    cardCopySearch === cardCopySearchDebounced
      ? filteredCardCopies
      : [];
  const ownedCardLoadError = ownedCardLoadErrorKey === ownedCardQueryKey;
  const ownedCardsLoading =
    cardCopySearch !== cardCopySearchDebounced ||
    (ownedCardResultKey !== ownedCardQueryKey && !ownedCardLoadError);
  const skinSearchTerm = skinCopySearch.trim().toLocaleLowerCase("pt-BR");
  const filteredSkinCopies = ownedSkins.filter((copy) =>
    `${copy.name} ${copy.rarity}`
      .toLocaleLowerCase("pt-BR")
      .includes(skinSearchTerm),
  );
  const selectedSkinCopy = ownedSkins.find((copy) => copy.id === skinCopyId);

  const refresh = useCallback(async () => {
    if (!user) return null;
    const request = ++refreshSeq.current;
    try {
      // Carteira e conteúdo da aba são independentes: em paralelo a página
      // pinta com uma ida ao servidor em vez de duas em série.
      const [wallet, shopOffers] = await Promise.all([
        api.gachaEconomyInventory(),
        mode === "shop" ? api.gachaEconomyShop() : Promise.resolve(null),
      ]);
      if (!mountedRef.current || request !== refreshSeq.current) return null;
      setInventory(wallet);
      if (mode === "shop" && shopOffers) {
        setOffers(shopOffers);
      } else if (mode === "market") {
        const [myListings, myItemListings, myOrders, missionState, copies] = await Promise.all([
          api.gachaEconomyMyListings(),
          api.gachaEconomyMyListings(1, "ITEM"),
          api.gachaEconomyMyOrders(),
          api.gachaEconomyMission(),
          api.gachaEconomyOwnedSkins(),
        ]);
        if (!mountedRef.current || request !== refreshSeq.current) return null;
        setMine(
          [
            ...myListings.items,
            ...myItemListings.items.filter((item) => item.itemType === "ITEM"),
          ].sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          ),
        );
        setOrders(myOrders.items);
        setMission(missionState);
        setOwnedSkins(copies.filter((copy) => copy.status === "ACTIVE"));
        setOwnedCardRetry((retry) => retry + 1);
      }
      return wallet;
    } catch (cause) {
      if (!mountedRef.current || request !== refreshSeq.current) return null;
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Mercado indisponível. Tente carregar novamente.",
      );
      return null;
    }
  }, [mode, user]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setCardCopySearchDebounced(cardCopySearch),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [cardCopySearch]);

  useEffect(() => {
    if (!user || mode !== "market") return;
    let active = true;
    void api
      .gachaCollection(
        user.id,
        ownedCardPage,
        48,
        "value",
        "",
        "",
        cardCopySearchDebounced,
      )
      .then((collection) => {
        if (!active) return;
        setOwnedCards(collection.data);
        setOwnedCardResultKey(ownedCardQueryKey);
        setOwnedCardLoadErrorKey("");
        setOwnedCardTotal(collection.meta.total);
        const totalPages = Math.max(1, collection.meta.totalPages);
        setOwnedCardTotalPages(totalPages);
        setOwnedCardPage((page) => Math.min(page, totalPages));
      })
      .catch((cause: unknown) => {
        if (active) {
          setOwnedCardLoadErrorKey(ownedCardQueryKey);
          setListingError(
            cause instanceof ApiError
              ? cause.message
              : "Não foi possível carregar suas cartas.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [
    user,
    mode,
    ownedCardPage,
    cardCopySearchDebounced,
    ownedCardRetry,
    ownedCardQueryKey,
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (mode === "market") {
        const [cardPage, skinPage] = await Promise.all([
          api.gachaEconomyListings("CARD"),
          api.gachaEconomyListings("SKIN"),
        ]);
        setCards(cardPage.items);
        setSkins(skinPage.items);
        setCardTotal(cardPage.total);
        setSkinTotal(skinPage.total);
        setCardPage(cardPage.page);
        setSkinPage(skinPage.page);
        if (user) {
          await api.gachaEconomyVisitMarket().catch(() => null);
          await refresh();
        }
      } else {
        // Odds é público e não depende da carteira: dispara junto, senão a
        // página espera odds + carteira + ofertas em série antes de pintar.
        const [oddsResult] = await Promise.all([
          api.gachaEconomyOdds(),
          user ? refresh() : Promise.resolve(null),
        ]);
        setOdds(oddsResult);
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Mercado indisponível. Tente carregar novamente.",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, user, refresh]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setMarketClock(Date.now());
    const timer = window.setInterval(() => {
      setResetCountdown(timeUntilReset());
      setMarketClock(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  async function act(
    key: string,
    action: () => Promise<unknown>,
    message: string,
    refreshBoard = false,
    reportError: (message: string) => void = setError,
  ) {
    if (busy !== null) return false;
    setBusy(key);
    setError("");
    reportError("");
    try {
      await action();
      toast(message, "success");
      await refresh();
      if (refreshBoard && mode === "market") {
        const [cardPage, skinPage] = await Promise.all([
          api.gachaEconomyListings("CARD"),
          api.gachaEconomyListings("SKIN"),
        ]);
        setCards(cardPage.items);
        setSkins(skinPage.items);
        setCardTotal(cardPage.total);
        setSkinTotal(skinPage.total);
        setCardPage(cardPage.page);
        setSkinPage(skinPage.page);
      }
      return true;
    } catch (cause) {
      reportError(
        cause instanceof ApiError ? cause.message : "Ação não concluída.",
      );
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function openBox(tier: GachaBoxTier) {
    if (
      !mountedRef.current ||
      openingRequest.current ||
      buyAndOpenLockRef.current ||
      busy !== null
    ) {
      return;
    }
    openingRequest.current = true;
    refreshSeq.current += 1;
    setBusy(`open-${tier}`);
    setError("");
    const seq = ++revealSeq.current;
    setOpenedBox({
      seq,
      tier,
      reward: null,
      error: "",
      visible: true,
    });
    try {
      const result = await api.gachaEconomyOpenBox(tier);
      if (!isValidBoxRewardPayload(result?.reward)) {
        throw new ApiError(
          502,
          "Resposta inválida do servidor ao confirmar a abertura.",
        );
      }
      if (!mountedRef.current) return;
      setOpenedBox((current) =>
        current && current.seq === seq
          ? { ...current, reward: result.reward }
          : current,
      );
      // Refresh is independent of the reveal and cannot turn a granted prize into an error.
      void refresh().then((updatedInventory) => {
        if (
          mountedRef.current &&
          seq === revealSeq.current &&
          updatedInventory
        ) {
          setRefreshedBoxInventory({ seq, inventory: updatedInventory });
        }
      });
    } catch (cause) {
      if (!mountedRef.current) return;
      const message =
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível confirmar a abertura.";
      setOpenedBox((current) =>
        current && current.seq === seq ? { ...current, error: message } : current,
      );
    } finally {
      openingRequest.current = false;
      if (mountedRef.current) setBusy(null);
    }
  }

  /** Buys whatever is missing (box and/or key), then opens, so one click covers the whole path. */
  async function buyAndOpen(
    tier: GachaBoxTier,
    needBox: boolean,
    needKey: boolean,
  ) {
    if (
      !mountedRef.current ||
      openingRequest.current ||
      buyAndOpenLockRef.current ||
      busy !== null
    ) {
      return;
    }
    buyAndOpenLockRef.current = true;
    let readyToOpen = false;
    try {
      if (
        needBox &&
        !(await act(
          `buy-${tier}`,
          () => api.gachaEconomyBuyBox(tier),
          `${BOX_LABEL[tier]} comprada.`,
        ))
      ) {
        return;
      }
      if (!mountedRef.current) return;
      if (
        needKey &&
        !(await act("key", api.gachaEconomyBuyKey, "Chave comprada."))
      ) {
        return;
      }
      if (!mountedRef.current) return;
      readyToOpen = true;
    } finally {
      buyAndOpenLockRef.current = false;
    }
    if (readyToOpen && mountedRef.current) {
      await openBox(tier);
    }
  }

  async function createOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orderTarget || orderTarget.itemType === "ITEM") return;
    const price = Number(orderPrice);
    if (!Number.isSafeInteger(price) || price < 1) {
      setError("Informe uma oferta inteira em Cristais.");
      return;
    }
    const completed = await act(
      `order-${orderTarget.id}`,
      () =>
        api.gachaEconomyCreateOrder({
          itemType: orderTarget.itemType === "CARD" ? "CARD" : "SKIN",
          itemId:
            orderTarget.itemType === "CARD"
              ? (orderTarget.item.cardId ?? orderTarget.item.id)
              : (orderTarget.item.skinId ?? orderTarget.item.id),
          price,
        }),
      "Oferta criada. Cristais reservados.",
    );
    if (completed) {
      setOrderTarget(null);
      setOrderPrice("");
    }
  }

  async function createMarketOffer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!offerTarget) return;
    const crystals = Number(offerCrystals || "0");
    if (
      !Number.isSafeInteger(crystals) ||
      crystals < 0 ||
      crystals > (inventory?.available ?? 0) ||
      offerCardIds.length > 5 ||
      (crystals === 0 && offerCardIds.length === 0 && offerItems.length === 0)
    ) {
      setError(
        "Ofereça itens, até 5 cartas e/ou Cristais dentro do saldo disponível.",
      );
      return;
    }
    const completed = await act(
      `offer-${offerTarget.id}`,
      () =>
        api.gachaEconomyCreateMarketOffer({
          itemType: offerTarget.itemType,
          listingId: offerTarget.id,
          crystals,
          items: offerItems,
          offeredUserCardIds: offerCardIds,
        }),
      "Proposta enviada. Os itens ficam reservados até a resposta.",
    );
    if (completed) {
      setOfferTarget(null);
      setOfferCrystals("");
      setOfferCardIds([]);
      setOfferCardCopies([]);
      setOfferItems([]);
      setOfferRefreshKey((key) => key + 1);
    }
  }

  async function listCard(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(cardPrice);
    if (!cardCopyId || !Number.isSafeInteger(price) || price < 1) {
      setListingError(
        "Escolha uma carta e informe um preço inteiro em Cristais.",
      );
      return;
    }
    const completed = await act(
      `card-${cardCopyId}`,
      () => api.gachaEconomyCreateCardListing(cardCopyId, price),
      "Carta anunciada no mercado.",
      true,
      setListingError,
    );
    if (completed) {
      setCardCopyId("");
      setSelectedCardCopy(null);
      setCardPrice("");
    }
  }

  async function cancelMarketListing(listing: GachaEconomyListingItem) {
    if (!window.confirm("Cancelar este anúncio e devolver o item à coleção?"))
      return;
    await act(
      `cancel-${listing.id}`,
      () => api.gachaEconomyCancelListing(listing.itemType, listing.id),
      "Anúncio cancelado.",
      true,
    );
  }

  async function listSkin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number(skinPrice);
    if (!skinCopyId || !Number.isSafeInteger(price) || price < 1) {
      setListingError(
        "Escolha uma skin e informe um preço inteiro em Cristais.",
      );
      return;
    }
    const completed = await act(
      `skin-${skinCopyId}`,
      () => api.gachaEconomyCreateSkinListing(skinCopyId, price),
      "Skin anunciada por 7 dias.",
      true,
      setListingError,
    );
    if (completed) {
      setSkinCopyId("");
      setSkinPrice("");
    }
  }

  async function showHistory(listing: GachaEconomyListingItem) {
    setBusy(`history-${listing.id}`);
    setError("");
    try {
      const itemId =
        listing.itemType === "CARD"
          ? (listing.item.cardId ?? listing.item.id)
          : (listing.item.skinId ?? listing.item.id);
      setHistory({
        name: itemName(listing),
        data: await api.gachaEconomyHistory(listing.itemType, itemId),
      });
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : "Histórico indisponível.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function loadMore(type: "CARD" | "SKIN") {
    const nextPage = type === "CARD" ? cardPage + 1 : skinPage + 1;
    setBusy(`more-${type}`);
    try {
      const page = await api.gachaEconomyListings(type, nextPage);
      if (type === "CARD") {
        setCards((current) => [...current, ...page.items]);
        setCardPage(page.page);
        setCardTotal(page.total);
      } else {
        setSkins((current) => [...current, ...page.items]);
        setSkinPage(page.page);
        setSkinTotal(page.total);
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível carregar mais anúncios.",
      );
    } finally {
      setBusy(null);
    }
  }

  function buyOffer(offer: GachaEconomyOffer) {
    const name =
      offer.card?.name ??
      offer.skin?.name ??
      (offer.itemType === "KEY" ? "Chave" : "Caixa Comum");
    setError("");
    setPurchase({
      name,
      price: offer.price,
      run: () =>
        act(
          `offer-${offer.id}`,
          () => api.gachaEconomyBuyOffer(offer.id),
          "Oferta comprada.",
        ),
    });
  }

  return (
    <main id="body-content" className={`mx-auto max-w-shelf px-4 pb-20 pt-8 ${mode === "market" ? "gacha-market-page" : ""}`}>
      <header
        className={`relative overflow-hidden border border-hairline bg-panel px-5 py-6 sm:px-8 sm:py-8 ${mode === "shop" ? "border-ice/20 bg-[radial-gradient(ellipse_at_top_right,rgba(56,232,218,0.12),transparent_55%)]" : "gacha-market-hero border-b"}`}
      >
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="shelf-label">
              {mode === "market" ? "Gacha / Mercado" : "Gacha / Loja"}
            </p>
            <h1 className="text-balance font-display text-3xl text-snow sm:text-4xl">
              {mode === "market" ? "Mercado entre jogadores" : "Loja do Gacha"}
            </h1>
            <p className="mt-2 max-w-xl text-pretty text-body-sm text-mist">
              {mode === "market"
                ? "Anuncie cartas e skins, negocie com outros jogadores e envie propostas de troca. Cristais são a moeda do mercado; pontos contam apenas no ranking."
                : "Confira a seleção diária, abra caixas e encontre capas e cosméticos."}
            </p>
          </div>
          <div className="w-full border border-ice/20 bg-ink/70 px-5 py-4 sm:w-auto sm:min-w-56">
            <p className="text-caption uppercase tracking-[0.16em] text-mist">
              Saldo disponível
            </p>
            <p className="mt-1 font-display text-3xl tabular-nums text-ice">
              {inventory ? inventory.available.toLocaleString("pt-BR") : "—"}
            </p>
            <p className="text-caption text-mist">Cristais para compras</p>
            {inventory && inventory.reserved > 0 && (
              <p className="text-caption tabular-nums text-mist">
                {inventory.reserved.toLocaleString("pt-BR")} reservado
              </p>
            )}
            {user && (
              <Link
                href="/gacha/cristais"
                className="mt-2 inline-flex min-h-11 items-center text-body-sm text-ice hover:underline"
              >
                Comprar Cristais
              </Link>
            )}
          </div>
        </div>
      </header>
      <nav
        aria-label={mode === "market" ? "Seções do mercado" : "Seções da loja"}
        className={`sticky top-0 z-10 -mx-4 mt-4 flex flex-wrap gap-2 border-b border-hairline bg-ink/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-ink/80 ${mode === "market" ? "gacha-market-nav" : ""}`}
      >
        {mode === "market" ? (
          <>
            <a href="#market-Cartas" className="btn-ghost min-h-11 px-4">
              Cartas
            </a>
            <a href="#market-Skins" className="btn-ghost min-h-11 px-4">
              Skins
            </a>
            {user && (
              <>
                <a href="#market-offers" className="btn-ghost min-h-11 px-4">
                  Propostas
                </a>
                <a
                  href="#listing-form-title"
                  className="btn-ghost min-h-11 px-4"
                >
                  Anunciar
                </a>
              </>
            )}
            <a href="#trade-title" className="btn-ghost min-h-11 px-4">
              Trocas entre jogadores
            </a>
            {user && (
              <a href="#positions-title" className="btn-ghost min-h-11 px-4">
                Minha atividade
              </a>
            )}
          </>
        ) : (
          <>
            {user && (
              <>
                <a href="#daily-shop-title" className="btn-ghost min-h-11 px-4">
                  Loja diária
                </a>
                <a href="#boxes-title" className="btn-ghost min-h-11 px-4">
                  Caixas
                </a>
                <a href="#retention-title" className="btn-ghost min-h-11 px-4">
                  Recompensas
                </a>
                <Link href="/gacha/recompensas" className="btn-ice min-h-11 px-4 inline-flex items-center">
                  Roleta &amp; Central de Recompensas
                </Link>
                <a href="#cosmetics" className="btn-ghost min-h-11 px-4">
                  Capas e cosméticos
                </a>
              </>
            )}
          </>
        )}
        <Link
          href={mode === "market" ? "/gacha/loja" : "/gacha/mercado"}
          className="btn-ghost min-h-11 px-4"
        >
          {mode === "market" ? "Ir para a Loja" : "Ir para o Mercado"}
        </Link>
      </nav>

      {mode === "market" && user && (
        <section
          aria-labelledby="market-eligibility-title"
          className="gacha-market-eligibility mt-5 border border-hairline bg-panel p-4 sm:flex sm:items-center sm:justify-between sm:gap-6"
        >
          <div>
            <h2
              id="market-eligibility-title"
              className="font-display text-lg text-snow"
            >
              Regras para negociar
            </h2>
            <p className="mt-1 text-body-sm text-mist">
              É necessário verificar o e-mail e ter uma conta com pelo menos 7
              dias.
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-body-sm sm:mt-0">
            <span className={user.isVerified ? "text-ice" : "text-signal"}>
              E-mail: {user.isVerified ? "verificado" : "verificação pendente"}
            </span>
            <span className={accountAgeReady ? "text-ice" : "text-signal"}>
              Conta:{" "}
              {accountAgeReady
                ? "7 dias completos"
                : `libera em ${accountEligibleAt?.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) ?? "—"}`}
            </span>
            {!user.isVerified && (
              <Link
                href={`/verificar-email?email=${encodeURIComponent(user.email)}`}
                className="inline-flex min-h-11 items-center text-ice underline underline-offset-4"
              >
                Verificar e-mail
              </Link>
            )}
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mt-5 border border-signal/50 bg-signal/10 p-4 text-body-sm text-signal"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            {!loading && (
              <button
                type="button"
                onClick={() => void load()}
                className="btn-ghost min-h-11 shrink-0 px-3 text-snow"
              >
                Tentar novamente
              </button>
            )}
          </div>
        </div>
      )}

      {mode === "shop" && openedBox?.visible && (
        <BoxReveal
          key={openedBox.seq}
          tier={openedBox.tier}
          reward={openedBox.reward}
          error={openedBox.error}
          onOpenAgain={
            refreshedBoxInventory?.seq === openedBox.seq &&
            refreshedBoxInventory.inventory[BOX_FIELD[openedBox.tier]] > 0 &&
            refreshedBoxInventory.inventory.keys > 0
              ? () => void openBox(openedBox.tier)
              : undefined
          }
          onClose={() =>
            setOpenedBox((current) => current && { ...current, visible: false })
          }
        />
      )}
      {mode === "shop" && openedBox && !openedBox.visible && (
        <aside className="mt-5 flex flex-wrap items-center justify-between gap-3 border border-ice/30 bg-panel p-4">
          <p role="status" className="text-body-sm text-snow">
            {openedBox.error ||
              (openedBox.reward
                ? boxRewardLabel(openedBox.reward)
                : "Confirmando a abertura da caixa…")}
          </p>
          <button
            data-box-result
            type="button"
            className="btn-ghost min-h-11 px-4"
            onClick={() =>
              setOpenedBox(
                (current) => current && { ...current, visible: true },
              )
            }
          >
            {openedBox.reward || openedBox.error
              ? "Ver resultado da caixa"
              : "Ver abertura"}
          </button>
        </aside>
      )}

      {loading ? (
        mode === "market" ? (
          <GachaPanelGridSkeleton
            count={6}
            label="Carregando mercado"
            className="mt-8"
          />
        ) : (
          <>
            <GachaOfferGridSkeleton
              count={3}
              label="Carregando ofertas da loja"
              className="mt-8"
            />
            <GachaPanelGridSkeleton
              count={3}
              label="Carregando caixas"
              className="mt-8"
            />
          </>
        )
      ) : (
        <>
          {mode === "shop" && user && (
            <>
              <ShopOfferSection
                id="daily-shop-title"
                title="Loja diária"
                description="Ofertas pessoais que renovam todos os dias."
                offers={offers.filter((offer) => offer.slot < 7)}
                available={inventory?.available ?? 0}
                busy={busy !== null}
                resetLabel={`Renova em ${resetCountdown} BRT`}
                onBuy={buyOffer}
                onInspectCard={(offer) => {
                  const inspection = shopInspection(offer);
                  if (inspection) setCardInspection(inspection);
                }}
              />
            </>
          )}

          {mode === "shop" && user && inventory && odds && (
            <section
              aria-labelledby="boxes-title"
              className="mt-9 scroll-mt-24"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2
                    id="boxes-title"
                    className="scroll-mt-24 font-display text-2xl text-snow"
                  >
                    Caixas
                  </h2>
                  <p className="mt-1 text-body-sm text-mist">
                    Toda abertura consome 1 caixa e 1 chave.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <KeyVault count={inventory.keys} />
                  <button
                    type="button"
                    disabled={
                      busy !== null || inventory.available < odds.keyPrice
                    }
                    onClick={() =>
                      void act("key", api.gachaEconomyBuyKey, "Chave comprada.")
                    }
                    className="btn-ghost min-h-11 px-4 disabled:opacity-40"
                  >
                    {busy === "key"
                      ? "Comprando…"
                      : `Comprar chave · ${odds.keyPrice.toLocaleString("pt-BR")} cristais`}
                  </button>
                </div>
              </div>
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {(["COMMON", "RARE", "PREMIUM"] as const).map((tier) => {
                  const count = inventory[BOX_FIELD[tier]];
                  const needBox = count === 0;
                  const needKey = inventory.keys === 0;
                  const canOpen = !needBox && !needKey;
                  const cost =
                    (needBox ? odds.boxPrices[tier] : 0) +
                    (needKey ? odds.keyPrice : 0);
                  const shortfall = Math.max(0, cost - inventory.available);
                  const accent =
                    tier === "PREMIUM"
                      ? "text-amber-300"
                      : tier === "RARE"
                        ? "text-violet-300"
                        : "text-mist";
                  return (
                    <article
                      key={tier}
                      className={`market-box border ${tier === "PREMIUM" ? "border-amber-300/30" : tier === "RARE" ? "border-violet-400/35" : "border-hairline"} bg-panel p-5 ${busy === `open-${tier}` ? "market-box-opening" : ""}`}
                    >
                      <div className="shop-box-art" data-tier={tier}>
                        <Image
                          src={`/gacha/box-${tier.toLowerCase()}.webp`}
                          alt=""
                          width={160}
                          height={160}
                          className="mx-auto h-32 w-32 object-contain"
                        />
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="font-display text-xl text-snow">
                          {BOX_LABEL[tier]}
                        </h3>
                        <span
                          className={`font-mono text-caption tabular-nums ${count > 0 ? accent : "text-mist"}`}
                        >
                          {count} caixa{count === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="mt-4 font-display text-2xl tabular-nums text-ice">
                        {odds.boxPrices[tier].toLocaleString("pt-BR")} cristais
                      </p>
                      <p className="mt-2 min-h-10 text-caption text-mist">
                        {canOpen
                          ? "Pronta para abrir com uma das suas chaves."
                          : needBox && needKey
                            ? "Falta a caixa e uma chave. Compramos as duas e abrimos."
                            : needBox
                              ? "Você tem chave. Falta a caixa."
                              : "Você tem a caixa. Falta uma chave para abrir."}
                      </p>
                      <div className="mt-4 grid gap-2">
                        {canOpen ? (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void openBox(tier)}
                            className="btn-ice min-h-11 disabled:opacity-40"
                          >
                            {busy === `open-${tier}` ? "Abrindo…" : "Abrir"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy !== null || shortfall > 0}
                            onClick={() =>
                              void buyAndOpen(tier, needBox, needKey)
                            }
                            className="btn-ice min-h-11 disabled:opacity-40"
                          >
                            {busy !== null
                              ? "Aguarde…"
                              : `Comprar e abrir · ${cost.toLocaleString("pt-BR")}`}
                          </button>
                        )}
                        {!canOpen && shortfall > 0 && (
                          <p role="status" className="text-caption text-mist">
                            Faltam {shortfall.toLocaleString("pt-BR")} cristais.
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={
                            busy !== null ||
                            inventory.available < odds.boxPrices[tier]
                          }
                          onClick={() =>
                            void act(
                              `buy-${tier}`,
                              () => api.gachaEconomyBuyBox(tier),
                              `${BOX_LABEL[tier]} comprada.`,
                            )
                          }
                          className="btn-ghost min-h-11 disabled:opacity-40"
                        >
                          {busy === `buy-${tier}`
                            ? "Comprando…"
                            : "Comprar só a caixa"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-caption text-mist">
                <span>
                  {inventory.spinResets} reset
                  {inventory.spinResets === 1 ? "" : "s"}
                </span>
                <button
                  type="button"
                  disabled={busy !== null || inventory.spinResets < 1}
                  onClick={() =>
                    void act(
                      "spin-reset",
                      api.gachaEconomyUseReset,
                      "5 previews restaurados.",
                    )
                  }
                  className="min-h-11 border border-hairline px-3 text-caption text-ice disabled:opacity-40"
                >
                  Usar reset
                </button>
                <span>Fidelidade: {inventory.loyaltyDays}/10 dias</span>
                {inventory.loyaltyRarePlusReady && (
                  <span className="text-ice">Próxima carta Rara+</span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-hairline pt-3 text-caption text-mist">
                <Image
                  src="/gacha/ampulheta-eter.png"
                  alt=""
                  width={24}
                  height={24}
                  className="h-6 w-6 shrink-0 object-contain"
                />
                <span>
                  <strong className="font-mono tabular-nums text-snow">
                    {(inventory.ampulhetaEter ?? 0).toLocaleString("pt-BR")}
                  </strong>{" "}
                  Ampulheta{(inventory.ampulhetaEter ?? 0) === 1 ? "" : "s"} do
                  Éter · zera o cooldown de coleta (não reinicia previews como o
                  Reset de giros)
                </span>
                {(inventory.ampulhetaEter ?? 0) > 0 && (
                  <Link
                    href="/gacha"
                    className="inline-flex min-h-11 items-center border border-hairline px-3 text-caption text-ice hover:border-ice/50"
                  >
                    Usar na sala do Gacha
                  </Link>
                )}
              </div>
            </section>
          )}

          {mode === "shop" && user && (
            <section
              aria-labelledby="retention-title"
              className="mt-10 border border-hairline bg-panel p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="retention-title"
                    className="font-display text-xl text-snow"
                  >
                    Ritual semanal
                  </h2>
                  <p className="mt-1 text-body-sm text-mist">
                    7 resgates em 10 dias liberam Caixa Rara + chave.
                  </p>
                  <p className="mt-1 text-body-sm text-mist">
                    Assistindo episódios hoje:{" "}
                    {(inventory?.watchEarnedToday ?? 0).toLocaleString("pt-BR")}{" "}
                    Cristais
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null || inventory?.dailyClaimedToday}
                    onClick={() =>
                      void act(
                        "daily",
                        api.gachaEconomyDaily,
                        `+${odds?.dailyBonus ?? 350} Cristais resgatados.`,
                      )
                    }
                    className="btn-ghost min-h-11 px-4"
                  >
                    {inventory?.dailyClaimedToday
                      ? "Resgatado hoje"
                      : `Resgatar ${odds?.dailyBonus ?? 350}`}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || !inventory?.weeklyRewardReady}
                    onClick={() =>
                      void act(
                        "weekly",
                        api.gachaEconomyWeekly,
                        "Recompensa de retenção resgatada.",
                      )
                    }
                    className="btn-ghost min-h-11 px-4 disabled:opacity-40"
                  >
                    Caixa semanal
                  </button>
                </div>
              </div>
            </section>
          )}

          {mode === "market" && user && mission && (
            <section className="gacha-market-mission mt-10 border border-hairline bg-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl text-snow">
                    Missão semanal do mercado
                  </h2>
                  <p className="mt-1 text-body-sm text-mist">
                    Visite em 3 dias e mantenha um anúncio ativo por 24 horas
                    para ganhar uma chave.
                  </p>
                  <p className="mt-2 text-caption text-mist">
                    Visitas: {mission.visits}/3 · Anúncio qualificado:{" "}
                    {mission.listingQualified ? "sim" : "ainda não"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy !== null || !mission.ready}
                  onClick={() =>
                    void act(
                      "mission",
                      api.gachaEconomyClaimMission,
                      "Chave da missão resgatada.",
                    )
                  }
                  className="btn-ice min-h-11 px-4 disabled:opacity-40"
                >
                  {mission.claimedAt
                    ? "Recompensa resgatada"
                    : "Resgatar chave"}
                </button>
              </div>
            </section>
          )}

          {mode === "market" && (
            <MarketSection
              title="Cartas"
              listings={cards}
              total={cardTotal}
              canLoadMore={cards.length < cardTotal}
              marketReady={marketReady}
              myId={user?.id}
              available={inventory?.available ?? 0}
              busy={busy}
              onLoadMore={() => void loadMore("CARD")}
              onBuy={(listing) => {
                setError("");
                setPurchase({
                  name: itemName(listing),
                  price: listing.price,
                  run: () =>
                    act(
                      `buy-${listing.id}`,
                      () => api.gachaEconomyBuyListing("CARD", listing.id),
                      "Carta comprada.",
                      true,
                    ),
                });
              }}
              onOrder={(listing) => {
                setError("");
                setOrderTarget(listing);
              }}
              onOffer={(listing) => {
                setError("");
                setOfferTarget(listing);
                setOfferItems([]);
                setOfferCrystals("");
                setOfferCardIds([]);
                setOfferCardCopies([]);
                setCardCopySearch("");
                setOwnedCardPage(1);
              }}
              onHistory={(listing) => void showHistory(listing)}
              onCancel={(listing) => void cancelMarketListing(listing)}
              onInspectCard={(listing) =>
                listing.itemType === "CARD" &&
                setCardInspection(listingInspection(listing))
              }
            />
          )}
          {mode === "market" && (
            <MarketSection
              title="Skins"
              listings={skins}
              total={skinTotal}
              canLoadMore={skins.length < skinTotal}
              marketReady={marketReady}
              myId={user?.id}
              available={inventory?.available ?? 0}
              busy={busy}
              onLoadMore={() => void loadMore("SKIN")}
              onBuy={(listing) => {
                setError("");
                setPurchase({
                  name: itemName(listing),
                  price: listing.price,
                  run: () =>
                    act(
                      `buy-${listing.id}`,
                      () => api.gachaEconomyBuyListing("SKIN", listing.id),
                      "Skin comprada.",
                      true,
                    ),
                });
              }}
              onOrder={(listing) => {
                setError("");
                setOrderTarget(listing);
              }}
              onOffer={(listing) => {
                setError("");
                setOfferTarget(listing);
                setOfferItems([]);
                setOfferCrystals("");
                setOfferCardIds([]);
                setOfferCardCopies([]);
                setCardCopySearch("");
                setOwnedCardPage(1);
              }}
              onHistory={(listing) => void showHistory(listing)}
              onCancel={(listing) => void cancelMarketListing(listing)}
              onInspectCard={(listing) =>
                listing.itemType === "CARD" &&
                setCardInspection(listingInspection(listing))
              }
            />
          )}

          {mode === "market" && (
            <GachaItemMarket
              inventory={inventory}
              marketReady={marketReady}
              refresh={async () => {
                await refresh();
                setOfferRefreshKey((key) => key + 1);
              }}
              refreshKey={offerRefreshKey}
              onOffer={(listing) => {
                setError("");
                setOfferTarget(listing);
                setOfferItems([]);
                setOfferCrystals("");
                setOfferCardIds([]);
                setOfferCardCopies([]);
                setCardCopySearch("");
                setOwnedCardPage(1);
              }}
            />
          )}

          {mode === "market" && user && (
            <GachaMarketOfferHub
              refreshKey={offerRefreshKey}
              canAccept={marketReady}
              onSettled={async () => {
                await refresh();
                setOfferRefreshKey((key) => key + 1);
              }}
            />
          )}

          {purchase && (
            <Modal
              open
              title={`Comprar ${purchase.name}`}
              onClose={() => {
                if (!busy) setPurchase(null);
              }}
              footer={
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setPurchase(null)}
                  className="btn-ghost min-h-11 px-4"
                >
                  Cancelar
                </button>
              }
            >
              <p className="text-body-sm text-mist">
                Confira o valor antes de confirmar a compra.
              </p>
              <dl className="my-4 space-y-3 text-body-sm">
                <div className="flex justify-between gap-3">
                  <dt>Preço</dt>
                  <dd className="text-ice">
                    {purchase.price.toLocaleString("pt-BR")} cristais
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Saldo após a compra</dt>
                  <dd>
                    {Math.max(
                      0,
                      (inventory?.available ?? 0) - purchase.price,
                    ).toLocaleString("pt-BR")}{" "}
                    cristais
                  </dd>
                </div>
              </dl>
              {error && (
                <p role="alert" className="mb-3 text-body-sm text-signal">
                  {error}
                </p>
              )}
              <button
                type="button"
                disabled={
                  busy !== null || (inventory?.available ?? 0) < purchase.price
                }
                onClick={async () => {
                  if (await purchase.run()) setPurchase(null);
                }}
                className="btn-ice min-h-11 w-full disabled:opacity-40"
              >
                {busy ? "Comprando…" : "Confirmar compra"}
              </button>
            </Modal>
          )}

          {history && (
            <Modal
              open
              onClose={() => setHistory(null)}
              title={`Histórico de ${history.name}`}
            >
              <p className="text-body-sm text-mist">
                Vendas dos últimos 30 dias
              </p>
              <dl className="mt-4 divide-y divide-hairline text-body-sm">
                <div className="flex justify-between py-3">
                  <dt className="text-mist">Vendas concluídas</dt>
                  <dd className="tabular-nums text-snow">
                    {history.data.volume}
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-mist">Preço mediano</dt>
                  <dd className="tabular-nums text-ice">
                    {history.data.median?.toLocaleString("pt-BR") ?? "—"}{" "}
                    cristais
                  </dd>
                </div>
                <div className="flex justify-between py-3">
                  <dt className="text-mist">Menor / maior preço</dt>
                  <dd className="tabular-nums text-snow">
                    {history.data.min?.toLocaleString("pt-BR") ?? "—"} /{" "}
                    {history.data.max?.toLocaleString("pt-BR") ?? "—"}
                  </dd>
                </div>
              </dl>
            </Modal>
          )}

          {orderTarget && (
            <Modal
              open
              onClose={() => {
                if (!busy) setOrderTarget(null);
              }}
              title={`Criar ordem para ${itemName(orderTarget)}`}
              footer={
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setOrderTarget(null)}
                  className="btn-ghost min-h-11 px-4"
                >
                  Cancelar
                </button>
              }
            >
              <form onSubmit={(event) => void createOrder(event)}>
                <p id="order-hint" className="text-body-sm text-mist">
                  Esta ordem vale para qualquer anúncio compatível, não é
                  enviada diretamente a este vendedor. Os Cristais ficam
                  reservados até uma compra, o cancelamento ou a expiração.
                </p>
                <label className="mt-5 block text-body-sm text-snow">
                  Valor em Cristais
                  <input
                    name="order-price"
                    type="number"
                    min={1}
                    max={inventory?.available}
                    step={1}
                    inputMode="numeric"
                    autoComplete="off"
                    required
                    aria-describedby="order-hint"
                    value={orderPrice}
                    onChange={(event) => setOrderPrice(event.target.value)}
                    className="field mt-2 min-h-11 w-full"
                  />
                </label>
                {error && (
                  <p role="alert" className="mt-3 text-body-sm text-signal">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy !== null || !inventory?.available}
                  className="btn-ice mt-4 min-h-11 w-full px-4"
                >
                  {busy ? "Reservando…" : "Reservar cristais"}
                </button>
              </form>
            </Modal>
          )}

          {offerTarget && (
            <Modal
              open
              size="wide"
              onClose={() => {
                if (!busy) setOfferTarget(null);
              }}
              title={`Propor por ${itemName(offerTarget)}`}
              footer={
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setOfferTarget(null)}
                  className="btn-ghost min-h-11 px-4"
                >
                  Cancelar
                </button>
              }
            >
              <form onSubmit={(event) => void createMarketOffer(event)}>
                <p className="text-body-sm text-mist">
                  Sua proposta vai diretamente para quem anunciou. Os itens,
                  cartas e Cristais escolhidos ficam reservados até a resposta.
                </p>
                <label className="mt-4 block text-body-sm text-snow">
                  Sua proposta em Cristais (opcional)
                  <input
                    type="number"
                    min={0}
                    max={inventory?.available ?? 0}
                    step={1}
                    inputMode="numeric"
                    autoComplete="off"
                    value={offerCrystals}
                    onChange={(event) => setOfferCrystals(event.target.value)}
                    className="field mt-2 min-h-11 w-full"
                  />
                </label>
                <fieldset className="mt-4">
                  <legend className="text-body-sm text-snow">
                    Escolha até 5 cartas
                  </legend>
                  {offerCardCopies.length > 0 && (
                    <ul
                      aria-label="Cartas selecionadas para oferecer"
                      className="mt-3 space-y-2"
                    >
                      {offerCardCopies.map((copy) => (
                        <li
                          key={copy.id}
                          className="flex items-center justify-between gap-3 border border-hairline p-2 text-body-sm text-snow"
                        >
                          <span className="truncate">
                            {copy.card.name} · edição #{copy.edition}
                          </span>
                          <button
                            type="button"
                            className="min-h-11 px-3 text-ice underline"
                            aria-label={`Remover ${copy.card.name} da proposta`}
                            onClick={() => {
                              setOfferCardIds((current) =>
                                current.filter((id) => id !== copy.id),
                              );
                              setOfferCardCopies((current) =>
                                current.filter((card) => card.id !== copy.id),
                              );
                            }}
                          >
                            Remover
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-2 max-h-72 space-y-2 overflow-y-auto border border-hairline p-3">
                    {ownedCardTotal === 0 ? (
                      <p className="text-body-sm text-mist">
                        Nenhuma carta disponível para oferecer.
                      </p>
                    ) : (
                      visibleOwnedCards.map((copy) => {
                        const checked = offerCardIds.includes(copy.id);
                        return (
                          <label
                            key={copy.id}
                            className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-hairline py-2 last:border-0"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!checked && offerCardIds.length >= 5}
                              onChange={() => {
                                setOfferCardIds((current) =>
                                  checked
                                    ? current.filter((id) => id !== copy.id)
                                    : [...current, copy.id],
                                );
                                setOfferCardCopies((current) =>
                                  checked
                                    ? current.filter(
                                        (card) => card.id !== copy.id,
                                      )
                                    : [...current, copy],
                                );
                              }}
                              aria-label={`Oferecer ${copy.card.name}, edição ${copy.edition}`}
                            />
                            <span className="min-w-0 text-body-sm text-snow">
                              <span className="block truncate">
                                {copy.card.name}
                              </span>
                              <span className="text-caption text-mist">
                                {copy.card.rarity} · {copy.foil} · edição #
                                {copy.edition}
                              </span>
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="mt-2 text-caption text-mist" role="status">
                    {offerCardIds.length} de 5 selecionadas
                  </p>
                  <p className="mt-2 text-caption text-mist">
                    Página {ownedCardPage} de {ownedCardTotalPages} ·{" "}
                    {ownedCardTotal} cartas
                  </p>
                  <PaginationControls
                    page={ownedCardPage}
                    totalPages={ownedCardTotalPages}
                    onPageChange={(page) => {
                      setOwnedCards([]);
                      setOwnedCardPage(page);
                    }}
                    label="Cartas disponíveis para oferecer"
                  />
                </fieldset>

                {inventory && (
                  <div className="mt-4">
                    <ItemRewardPicker
                      catalog={inventory.itemCatalog ?? []}
                      value={offerItems}
                      onChange={setOfferItems}
                      inventory={inventory}
                      disabled={busy !== null}
                    />
                  </div>
                )}
                <p className="mt-4 text-body-sm text-ice" aria-live="polite">
                  Proposta:{" "}
                  {Number(offerCrystals || "0").toLocaleString("pt-BR")}{" "}
                  Cristais + {offerCardIds.length} carta(s) +{" "}
                  {offerItems
                    .reduce((sum, row) => sum + row.quantity, 0)
                    .toLocaleString("pt-BR")}{" "}
                  item(ns).
                </p>
                <p className="mt-4 text-caption text-mist">
                  Cristais são a moeda do mercado. Pontos de ranking não podem
                  ser usados em propostas.
                </p>
                {error && (
                  <p role="alert" className="mt-3 text-body-sm text-signal">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="btn-ice mt-4 min-h-11 w-full px-4 disabled:opacity-40"
                >
                  {busy === `offer-${offerTarget.id}`
                    ? "Enviando proposta…"
                    : "Enviar proposta"}
                </button>
              </form>
            </Modal>
          )}

          {mode === "market" && user && (
            <section aria-labelledby="listing-form-title" className="mt-10">
              <div>
                <h2
                  id="listing-form-title"
                  className="scroll-mt-24 font-display text-2xl text-snow"
                >
                  Anuncie cartas e skins
                </h2>
                <p className="mt-2 max-w-2xl text-body-sm text-mist">
                  Escolha uma cópia da sua coleção e defina quanto quer receber.
                  Enquanto o anúncio estiver ativo, a cópia fica reservada; ao
                  cancelar, ela volta para sua coleção.
                </p>
                {listingError && (
                  <p role="alert" className="mt-3 text-body-sm text-signal">
                    {listingError}
                  </p>
                )}
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <form
                  onSubmit={(event) => void listCard(event)}
                  className="grid content-start gap-4 border border-hairline bg-panel p-5"
                >
                  <h3 className="font-display text-xl text-snow">Carta</h3>
                  <fieldset className="min-w-0">
                    <legend className="text-body-sm text-mist">
                      Escolha uma carta
                    </legend>
                    <SearchField
                      name="card-copy-search"
                      value={cardCopySearch}
                      onChange={(event) => {
                        setOwnedCards([]);
                        setOwnedCardPage(1);
                        setCardCopySearch(event.target.value);
                      }}
                      placeholder="Buscar por nome ou anime…"
                      autoComplete="off"
                      aria-label="Buscar carta da coleção"
                      className="mt-2 w-full"
                    />
                    <p className="mt-2 text-caption text-mist" role="status">
                      {visibleOwnedCards.length} de {ownedCardTotal} cartas
                      {cardCopyId ? " · 1 selecionada" : " disponíveis"}
                    </p>
                    {cardCopyId && (
                      <p className="mt-1 text-body-sm text-ice">
                        Selecionada:{" "}
                        {selectedCardCopy?.card.imageHidden
                          ? "Carta misteriosa"
                          : (selectedCardCopy?.card.name ?? "carta")}
                      </p>
                    )}
                    <ul
                      aria-label="Cartas disponíveis para anúncio"
                      className="mt-2 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
                    >
                      {visibleOwnedCards.map((copy) => {
                        const selected = cardCopyId === copy.id;
                        const name = copy.card.imageHidden
                          ? "Carta misteriosa"
                          : copy.card.name;
                        return (
                          <li key={copy.id}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                setCardCopyId(copy.id);
                                setSelectedCardCopy(copy);
                              }}
                              className={`flex min-h-24 w-full items-center gap-3 border p-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${selected ? "border-ice bg-ice/10" : "border-hairline bg-ink hover:border-ice/50"}`}
                            >
                              <GachaItemThumbnail
                                image={
                                  copy.card.imageHidden ? null : copy.card.image
                                }
                                className="h-20 w-14 shrink-0"
                              />
                              <span className="min-w-0">
                                <span className="block break-words text-body-sm text-snow">
                                  {name}
                                </span>
                                <span className="mt-1 block text-caption text-mist">
                                  {copy.card.rarity} · {copy.foil}
                                </span>
                                <span className="block text-caption text-mist">
                                  Edição #{copy.edition}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {ownedCardsLoading && (
                      <p role="status" className="mt-3 text-body-sm text-mist">
                        Carregando cartas…
                      </p>
                    )}
                    {ownedCardLoadError && (
                      <p role="alert" className="mt-3 text-body-sm text-signal">
                        Não foi possível carregar esta página.{" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() =>
                            setOwnedCardRetry((retry) => retry + 1)
                          }
                        >
                          Tentar novamente
                        </button>
                      </p>
                    )}
                    {!ownedCardsLoading &&
                      !ownedCardLoadError &&
                      ownedCardTotal === 0 &&
                      cardCopySearch && (
                        <p className="mt-3 text-body-sm text-mist">
                          Nenhuma carta corresponde à busca.
                        </p>
                      )}
                    {!ownedCardsLoading &&
                      !ownedCardLoadError &&
                      ownedCardTotal > 0 &&
                      visibleOwnedCards.length === 0 && (
                        <p className="mt-3 text-body-sm text-mist">
                          Nenhuma carta disponível nesta página.
                        </p>
                      )}
                    <p className="mt-2 text-caption text-mist">
                      Página {ownedCardPage} de {ownedCardTotalPages}
                    </p>
                    <PaginationControls
                      page={ownedCardPage}
                      totalPages={ownedCardTotalPages}
                      onPageChange={(page) => {
                        setOwnedCards([]);
                        setOwnedCardPage(page);
                      }}
                      label="Cartas da coleção para anúncio"
                    />
                    {!ownedCardsLoading &&
                      !ownedCardLoadError &&
                      ownedCardTotal === 0 &&
                      !cardCopySearch && (
                        <p className="mt-2 text-caption text-mist">
                          Sem cópias disponíveis? Veja sua{" "}
                          <Link
                            href="/gacha/colecao"
                            className="text-ice underline underline-offset-4"
                          >
                            coleção de cartas
                          </Link>
                          .
                        </p>
                      )}
                  </fieldset>
                  <label className="text-body-sm text-mist">
                    Quanto quer receber (Cristais)
                    <input
                      name="card-price"
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      value={cardPrice}
                      onChange={(event) => setCardPrice(event.target.value)}
                      aria-describedby="card-price-help"
                      className="field mt-2 min-h-11 w-full"
                    />
                    <span
                      id="card-price-help"
                      className="mt-1 block text-caption text-mist"
                    >
                      Informe um valor inteiro, a partir de 1 cristal.
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={!marketReady || busy !== null || !cardCopyId}
                    className="btn-ice min-h-11 px-4 disabled:opacity-40"
                  >
                    {busy === `card-${cardCopyId}`
                      ? "Anunciando…"
                      : "Anunciar carta"}
                  </button>
                </form>
                <form
                  onSubmit={(event) => void listSkin(event)}
                  className="grid content-start gap-4 border border-hairline bg-panel p-5"
                >
                  <h3 className="font-display text-xl text-snow">Skin</h3>
                  <fieldset className="min-w-0">
                    <legend className="text-body-sm text-mist">
                      Escolha uma skin
                    </legend>
                    {ownedSkins.length > 0 && (
                      <SearchField
                        name="skin-copy-search"
                        value={skinCopySearch}
                        onChange={(event) =>
                          setSkinCopySearch(event.target.value)
                        }
                        placeholder="Buscar por nome ou raridade…"
                        autoComplete="off"
                        aria-label="Buscar skin da coleção"
                        className="mt-2 w-full"
                      />
                    )}
                    <p className="mt-2 text-caption text-mist" role="status">
                      {filteredSkinCopies.length} de {ownedSkins.length} skins
                      {skinCopyId ? " · 1 selecionada" : " disponíveis"}
                    </p>
                    {skinCopyId && (
                      <p className="mt-1 text-body-sm text-ice">
                        Selecionada: {selectedSkinCopy?.name ?? "skin"}
                      </p>
                    )}
                    <ul
                      aria-label="Skins disponíveis para anúncio"
                      className="mt-2 grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
                    >
                      {filteredSkinCopies.map((copy) => {
                        const selected = skinCopyId === copy.id;
                        return (
                          <li key={copy.id}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setSkinCopyId(copy.id)}
                              className={`flex min-h-24 w-full items-center gap-3 border p-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${selected ? "border-ice bg-ice/10" : "border-hairline bg-ink hover:border-ice/50"}`}
                            >
                              <GachaItemThumbnail
                                image={copy.imageUrl}
                                className="h-20 w-14 shrink-0"
                              />
                              <span className="min-w-0">
                                <span className="block break-words text-body-sm text-snow">
                                  {copy.name}
                                </span>
                                <span className="mt-1 block text-caption text-mist">
                                  {copy.rarity}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {ownedSkins.length > 0 &&
                      filteredSkinCopies.length === 0 && (
                        <p className="mt-3 text-body-sm text-mist">
                          Nenhuma skin corresponde à busca.
                        </p>
                      )}
                    {ownedSkins.length === 0 && (
                      <p className="mt-2 text-caption text-mist">
                        Sem skins disponíveis? Veja suas{" "}
                        <Link
                          href="/gacha/skins"
                          className="text-ice underline underline-offset-4"
                        >
                          skins
                        </Link>
                        .
                      </p>
                    )}
                  </fieldset>
                  <label className="text-body-sm text-mist">
                    Quanto quer receber (Cristais)
                    <input
                      name="skin-price"
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      value={skinPrice}
                      onChange={(event) => setSkinPrice(event.target.value)}
                      aria-describedby="skin-price-help"
                      className="field mt-2 min-h-11 w-full"
                    />
                    <span
                      id="skin-price-help"
                      className="mt-1 block text-caption text-mist"
                    >
                      Informe um valor inteiro, a partir de 1 cristal.
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={!marketReady || busy !== null || !skinCopyId}
                    className="btn-ice min-h-11 px-4 disabled:opacity-40"
                  >
                    {busy === `skin-${skinCopyId}`
                      ? "Anunciando…"
                      : "Anunciar skin"}
                  </button>
                </form>
              </div>
            </section>
          )}

          {mode === "market" && <GachaTradeHub />}

          {mode === "market" && user && (
            <section aria-labelledby="positions-title" className="mt-10">
              <h2
                id="positions-title"
                className="scroll-mt-24 font-display text-2xl text-snow"
              >
                Meus anúncios e ofertas
              </h2>
              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                <PositionList
                  title="Anúncios"
                  empty="Nenhum anúncio ativo."
                  items={mine.map((listing) => ({
                    id: listing.id,
                    name: itemName(listing),
                    detail: `${listing.price.toLocaleString("pt-BR")} cristais · ${timeLeft(listing.expiresAt)}`,
                    cancel: async () => {
                      if (
                        !window.confirm(
                          "Cancelar este anúncio e devolver o item à coleção?",
                        )
                      )
                        return;
                      await act(
                        `cancel-${listing.id}`,
                        () =>
                          api.gachaEconomyCancelListing(
                            listing.itemType,
                            listing.id,
                          ),
                        "Anúncio cancelado.",
                        true,
                      );
                    },
                  }))}
                  busy={busy}
                />
                <PositionList
                  title="Ofertas de compra"
                  empty="Nenhuma oferta de compra ativa."
                  items={orders.map((order) => ({
                    id: order.id,
                    name:
                      order.card?.name ?? order.skin?.name ?? order.itemType,
                    detail: `${order.price.toLocaleString("pt-BR")} cristais · ${timeLeft(order.expiresAt)}`,
                    cancel: async () => {
                      if (
                        !window.confirm(
                          "Cancelar esta oferta e liberar os cristais?",
                        )
                      )
                        return;
                      await act(
                        `cancel-${order.id}`,
                        () => api.gachaEconomyCancelOrder(order.id),
                        "Oferta cancelada.",
                      );
                    },
                  }))}
                  busy={busy}
                />
              </div>
            </section>
          )}

          {mode === "shop" && user && inventory && <GachaEssences inventory={inventory} refresh={refresh} disabled={busy !== null} />}

          {mode === "shop" && user && (
            <GachaCosmeticShop
              balance={inventory?.available ?? null}
              onPurchase={refresh}
            />
          )}

          {!user && (
            <div className="mt-10 border border-ice/30 bg-panel p-5 text-body-sm text-mist">
              <Link href="/login" className="text-ice hover:text-snow">
                Entre
              </Link>{" "}
              {mode === "market"
                ? " para anunciar itens, criar ofertas e enviar propostas de troca."
                : " para comprar ofertas, abrir caixas e resgatar recompensas."}
            </div>
          )}

          {mode === "shop" && odds && (
            <details
              id="box-odds"
              open
              className="mt-10 border border-hairline bg-panel p-5"
            >
              <summary className="min-h-11 cursor-pointer font-display text-xl text-snow focus-visible:ring-2 focus-visible:ring-ice">
                Probabilidades das caixas · versão {odds.version ?? "inicial"}
              </summary>
              <div className="mt-5 grid gap-5 lg:grid-cols-3">
                {(["COMMON", "RARE", "PREMIUM"] as const).map((tier) => {
                  const categoryWeights = odds.categories[tier] ?? {};
                  const categoryTotal = Object.values(categoryWeights).reduce(
                    (sum, value) => sum + value,
                    0,
                  );
                  const itemDrops = itemDropProbabilities(odds, tier);
                  const essenceWeights = odds.essenceKindWeights?.[tier];
                  const essenceTotal = Object.values(
                    essenceWeights ?? {},
                  ).reduce((sum, weight) => sum + weight, 0);
                  return (
                    <div key={tier}>
                      <h3 className="font-display text-body-sm text-ice">
                        Caixa {BOX_LABEL[tier]}
                      </h3>
                      <dl className="mt-2 space-y-1 text-caption text-mist">
                        {Object.entries(categoryWeights).map(
                          ([name, chance]) => (
                            <div
                              key={name}
                              className="flex justify-between gap-4"
                            >
                              <dt>{BOX_CATEGORY_LABEL[name] ?? name}</dt>
                              <dd className="tabular-nums">
                                {categoryTotal > 0
                                  ? formatChance(chance / categoryTotal)
                                  : "Indisponível"}
                              </dd>
                            </div>
                          ),
                        )}
                      </dl>
                      <h4 className="mt-4 font-display text-body-sm text-ice">
                        Detalhe dos itens · por abertura
                      </h4>
                      {itemDrops === null ? (
                        <p className="mt-2 text-caption text-mist">
                          Detalhamento indisponível.
                        </p>
                      ) : (categoryWeights.ITEM ?? 0) <= 0 ||
                        itemDrops.length === 0 ? (
                        <p className="mt-2 text-caption text-mist">
                          Esta caixa não concede itens na configuração ativa.
                        </p>
                      ) : (
                        <dl className="mt-2 space-y-1 text-caption text-mist">
                          {itemDrops.map(({ kind, amount, probability }) => (
                            <div
                              key={`${kind}-${amount}`}
                              className="flex justify-between gap-4"
                            >
                              <dt>
                                {ITEM_KIND_LABEL[kind] ?? kind}
                                {kind === "PROTECAO" || kind === "EXTRATOR_FOIL"
                                  ? ""
                                  : ` · ${amount}`}
                              </dt>
                              <dd className="tabular-nums">
                                {formatChance(probability)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      <h4 className="mt-4 font-display text-body-sm text-ice">
                        Essências · por abertura
                      </h4>
                      {(categoryWeights.ESSENCE ?? 0) <= 0 ? (
                        <p className="mt-2 text-caption text-mist">
                          Esta caixa não concede Essências na configuração
                          ativa.
                        </p>
                      ) : !essenceWeights || essenceTotal <= 0 ? (
                        <p className="mt-2 text-caption text-mist">
                          Detalhamento indisponível.
                        </p>
                      ) : (
                        <dl className="mt-2 space-y-1 text-caption text-mist">
                          {Object.entries(essenceWeights)
                            .filter(([, weight]) => weight > 0)
                            .map(([kind, weight]) => (
                              <div
                                key={kind}
                                className="flex justify-between gap-4"
                              >
                                <dt>
                                  {inventory?.itemCatalog?.find(
                                    (item) => item.id === kind,
                                  )?.name ??
                                    `Essência ${kind.replace("ESSENCIA_", "").toLowerCase()}`}
                                </dt>
                                <dd className="tabular-nums">
                                  {formatChance(
                                    (((categoryWeights.ESSENCE ?? 0) /
                                      categoryTotal) *
                                      weight) /
                                      essenceTotal,
                                  )}
                                </dd>
                              </div>
                            ))}
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-5 text-caption text-mist">
                As chances por abertura usam os pesos ativos da versão exibida,
                sem bônus de fidelidade; com o bônus, a caixa garante uma carta
                e não concede item. O detalhamento dos itens está incluído na
                chance de “Itens”.
              </p>
            </details>
          )}
        </>
      )}
      {cardInspection && (
        <CardPreview
          inspection={cardInspection}
          onClose={() => setCardInspection(null)}
        />
      )}
    </main>
  );
}

function ShopOfferSection({
  id,
  title,
  description,
  offers,
  available,
  busy,
  resetLabel,
  onBuy,
  onInspectCard,
}: {
  id: string;
  title: string;
  description: string;
  offers: GachaEconomyOffer[];
  available: number;
  busy: boolean;
  resetLabel?: string;
  onBuy: (offer: GachaEconomyOffer) => void;
  onInspectCard: (offer: GachaEconomyOffer) => void;
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={id} className="scroll-mt-24 font-display text-2xl text-snow">
            {title}
          </h2>
          <p className="mt-1 text-body-sm text-mist">{description}</p>
        </div>
        {resetLabel && (
          <span className="text-caption tabular-nums text-mist">
            {resetLabel}
          </span>
        )}
      </div>
      {offers.length === 0 ? (
        <p className="mt-4 border border-dashed border-hairline p-5 text-body-sm text-mist">
          Nenhuma oferta disponível nesta seleção agora.
        </p>
      ) : (
        <GachaOfferGrid
          empty={offers.length === 0}
          emptyLabel="Nenhuma oferta disponível nesta seleção agora."
        >
          {offers.map((offer) => {
            const name =
              (offer.card?.imageHidden
                ? "Carta misteriosa"
                : offer.card?.name) ??
              offer.skin?.name ??
              (offer.itemType === "KEY" ? "Chave" : "Caixa comum");
            const rarity = offer.skin?.rarity ?? offer.card?.rarity;
            const shortfall = Math.max(0, offer.price - available);
            const inspection = shopInspection(offer);
            return (
              <GachaOfferCard
                as="li"
                key={offer.id}
                artwork={
                  <GachaArtworkBay
                    name={name}
                    image={
                      offer.card?.imageHidden
                        ? null
                        : (offer.card?.image ?? offer.skin?.imageUrl)
                    }
                    onInspectCard={
                      inspection ? () => onInspectCard(offer) : undefined
                    }
                    details={[
                      offer.itemType === "SKIN"
                        ? "Skin"
                        : offer.itemType === "CARD"
                          ? "Carta"
                          : name,
                      rarity,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                }
                caption={
                  <span className="text-mist">
                    {offer.itemType === "SKIN"
                      ? "Skin"
                      : offer.itemType === "CARD"
                        ? "Carta"
                        : "Consumível"}
                    {rarity ? ` · ${rarity}` : ""}
                  </span>
                }
                captionAside={
                  offer.discount > 0 ? (
                    <GachaBadge>−{offer.discount}%</GachaBadge>
                  ) : null
                }
                title={name}
                description={
                  offer.itemType === "SKIN"
                    ? "Uma cópia de skin para sua coleção."
                    : offer.itemType === "KEY"
                      ? "Abre uma caixa do seu inventário. A caixa é adquirida separadamente."
                      : offer.itemType === "COMMON_BOX"
                        ? "Recompensa aleatória. Precisa de 1 chave para abrir."
                        : "Uma carta para sua coleção."
                }
                price={
                  <GachaPriceTag
                    amount={offer.price.toLocaleString("pt-BR")}
                    suffix="Cristais"
                  />
                }
                notes={
                  <p className="mt-2 text-caption text-mist">
                    {offer.purchasedAt
                      ? "Esta oferta já foi comprada."
                      : shortfall > 0
                        ? `Faltam ${shortfall.toLocaleString("pt-BR")} Cristais.`
                        : "Disponível · 1 compra por oferta"}
                  </p>
                }
                actions={
                  <button
                    type="button"
                    disabled={busy || !!offer.purchasedAt || shortfall > 0}
                    onClick={() => onBuy(offer)}
                    className="btn-ice min-h-11 w-full px-3 disabled:opacity-40"
                  >
                    {offer.purchasedAt ? "Comprado" : "Comprar"}
                  </button>
                }
              />
            );
          })}
        </GachaOfferGrid>
      )}
    </section>
  );
}

function MarketSection({
  title,
  listings,
  total,
  canLoadMore,
  marketReady,
  myId,
  available,
  busy,
  onLoadMore,
  onBuy,
  onOrder,
  onOffer,
  onHistory,
  onCancel,
  onInspectCard,
}: {
  title: string;
  listings: GachaEconomyListingItem[];
  total: number;
  canLoadMore: boolean;
  marketReady: boolean;
  myId?: string;
  available: number;
  busy: string | null;
  onLoadMore: () => void;
  onBuy: (listing: GachaEconomyListingItem) => void;
  onOrder: (listing: GachaEconomyListingItem) => void;
  onOffer: (listing: GachaEconomyListingItem) => void;
  onHistory: (listing: GachaEconomyListingItem) => void;
  onCancel: (listing: GachaEconomyListingItem) => void;
  onInspectCard: (listing: GachaEconomyListingItem) => void;
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const visibleListings = normalizedQuery
    ? listings.filter((listing) =>
        [
          itemName(listing),
          listing.item.animeTitle,
          listing.item.card?.animeTitle,
          listing.item.rarity,
          listing.item.card?.rarity,
          listing.item.foil,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("pt-BR")
          .includes(normalizedQuery),
      )
    : listings;

  return (
    <section className="gacha-market-listings mt-10" aria-labelledby={`market-${title}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id={`market-${title}`}
            className="scroll-mt-24 font-display text-2xl text-snow"
          >
            {title} no mercado
          </h2>
          <span className="text-caption tabular-nums text-mist">
            {normalizedQuery ? `${visibleListings.length} de ` : ""}
            {total} ativos
          </span>
        </div>
        <label className="w-full text-caption text-mist sm:w-auto">
          Buscar {title.toLocaleLowerCase("pt-BR")}
          <SearchField
            name={`market-search-${title}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nome ou anime…"
            autoComplete="off"
            className="mt-1"
            containerClassName="w-full sm:w-56"
          />
        </label>
      </div>
      <p className="mt-3 text-caption text-mist" role="status">
        Busca nos {listings.length} anúncios carregados
        {canLoadMore ? "; carregue mais para ampliar os resultados." : "."}
      </p>
      {query && (
        <button
          type="button"
          onClick={() => setQuery("")}
          className="btn-ghost mt-2 min-h-11 px-3"
        >
          Limpar busca
        </button>
      )}
      <GachaOfferGrid
        empty={visibleListings.length === 0}
        emptyLabel={
          normalizedQuery
            ? "Nenhum anúncio corresponde à busca."
            : "Ainda não há anúncios nesta categoria. Volte mais tarde para ver novas ofertas."
        }
      >
        {visibleListings.map((listing) => {
          const own = listing.userId === myId;
          const seller = listing.user ?? {
            name: null,
            userName: null,
          };
          return (
            <GachaOfferCard
              as="li"
              key={listing.id}
              artwork={
                <GachaArtworkBay
                  name={itemName(listing)}
                  image={
                    listing.item.card?.imageHidden
                      ? null
                      : (listing.item.image ??
                        listing.item.imageUrl ??
                        listing.item.card?.image)
                  }
                  onInspectCard={
                    listing.itemType === "CARD"
                      ? () => onInspectCard(listing)
                      : undefined
                  }
                  details={[
                    listing.item.rarity ?? listing.item.card?.rarity,
                    listing.item.foil,
                    listing.item.animeTitle ?? listing.item.card?.animeTitle,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              }
              caption={
                <span className="text-mist">
                  {[
                    listing.item.rarity ?? listing.item.card?.rarity,
                    listing.item.foil,
                    listing.item.animeTitle ?? listing.item.card?.animeTitle,
                  ]
                    .filter(Boolean)
                    .join(" · ") || listing.itemType}
                </span>
              }
              title={itemName(listing)}
              price={
                <GachaPriceTag amount={listing.price.toLocaleString("pt-BR")} />
              }
              actions={
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => onHistory(listing)}
                    className="btn-ghost min-h-11 disabled:opacity-40"
                  >
                    Histórico
                  </button>
                  {own ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => onCancel(listing)}
                      className="btn-ghost min-h-11 disabled:opacity-40"
                    >
                      {busy === `cancel-${listing.id}`
                        ? "Removendo…"
                        : "Cancelar anúncio"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!marketReady || busy !== null}
                        onClick={() => onOrder(listing)}
                        className="btn-ghost min-h-11 disabled:opacity-40"
                      >
                        Ordem de compra
                      </button>
                      <button
                        type="button"
                        disabled={!marketReady || busy !== null}
                        onClick={() => onOffer(listing)}
                        className="btn-ghost col-span-2 min-h-11 disabled:opacity-40"
                      >
                        Propor ao vendedor
                      </button>
                      <button
                        type="button"
                        disabled={
                          !marketReady ||
                          busy !== null ||
                          available < listing.price
                        }
                        onClick={() => onBuy(listing)}
                        className="btn-ice col-span-2 min-h-11 disabled:opacity-40"
                      >
                        {busy === `buy-${listing.id}`
                          ? "Comprando…"
                          : "Comprar pelo preço"}
                      </button>
                    </>
                  )}
                </div>
              }
            >
              {listing.item.edition != null && (
                <p className="mt-2 text-caption text-mist">
                  Edição #{listing.item.edition}
                  {listing.item.condition != null
                    ? ` · Desgaste ${listing.item.condition.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}`
                    : ""}
                </p>
              )}
              <p className="mt-2 text-caption text-mist">
                Anunciado por{" "}
                <UserProfilePreview
                  user={seller}
                  className="text-ice underline decoration-hairline underline-offset-2 hover:text-snow"
                >
                  {seller.name?.trim() || `@${seller.userName ?? "jogador"}`}
                </UserProfilePreview>
              </p>
              {marketReady && available < listing.price && (
                <p className="mt-2 text-caption text-mist">
                  Faltam {(listing.price - available).toLocaleString("pt-BR")}{" "}
                  cristais.
                </p>
              )}
              <p className="mt-2 text-caption text-mist">
                Expira em {timeLeft(listing.expiresAt)}
              </p>
            </GachaOfferCard>
          );
        })}
      </GachaOfferGrid>
      {canLoadMore && (
        <button
          type="button"
          disabled={busy !== null}
          onClick={onLoadMore}
          className="btn-ghost mt-4 min-h-11 w-full disabled:opacity-40 sm:w-auto sm:px-5"
        >
          {busy === `more-${title === "Cartas" ? "CARD" : "SKIN"}`
            ? "Carregando…"
            : "Carregar mais"}
        </button>
      )}
    </section>
  );
}

function PositionList({
  title,
  empty,
  items,
  busy,
}: {
  title: string;
  empty: string;
  items: Array<{
    id: string;
    name: string;
    detail: string;
    cancel: () => Promise<unknown>;
  }>;
  busy: string | null;
}) {
  return (
    <div>
      <h3 className="font-display text-xl text-snow">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-body-sm text-mist">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-hairline border border-hairline bg-panel">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-body-sm text-snow">{item.name}</p>
                <p className="text-caption tabular-nums text-mist">
                  {item.detail}
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void item.cancel()}
                className="btn-ghost min-h-11 shrink-0 px-3 disabled:opacity-40"
              >
                Cancelar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
