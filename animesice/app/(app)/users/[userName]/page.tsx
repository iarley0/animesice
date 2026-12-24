"use client";

import { Season, Likes } from "@/features/profile/components/Season";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "@/runtime/navigation";
import { api, ApiError } from "@/lib/api";
import type {
  GachaFeatured,
  GachaProfileShowcase,
  GachaPull,
  PublicUserProfile,
  PublicActivityEvent,
  UserRating,
  PublicFavoriteItem,
  PublicAnimeListItem,
  UserSearchResult,
  WatchStatus,
} from "@/types";
import {
  ProfileAbout,
  ProfileActivity,
  ProfileCollection,
  ProfileCurrentlyWatching,
  ProfileFavorites,
  ProfileFollowList,
  ProfileGacha,
  ProfileHero,
  ProfileNav,
  ProfileRatings,
  ProfileShowcase,
  ProfileStats,
  ProfileTaste,
  ProfileWishlist,
  ProfileLists,
  type ProfileTab,
} from "@/features/profile/public-page";
import { buildTaste } from "@/features/profile";
import { DiscordIcon } from "@/components/common/DiscordIcon";
import { shouldShowDiscord } from "@/features/community-lists/logic";

const LIMIT = 24;

/** Mapa de ?tab= legado (ProfileDashboard) para as tabs novas. */
const TAB_ALIASES: Record<string, ProfileTab> = {
  comments: "activity",
  ratings: "ratings",
  favorites: "favorites",
  biblioteca: "collection",
  overview: "overview",
  activity: "activity",
  collection: "collection",
  gacha: "gacha",
  wishlist: "wishlist",
};

export default function PublicProfilePage({
  params,
}: {
  params: { userName: string };
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [error, setError] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");

  // --- Dados da visão geral (carregados em paralelo) ---
  const [list, setList] = useState<PublicAnimeListItem[]>([]);
  const [listTotal, setListTotal] = useState(0);
  const [activity, setActivity] = useState<PublicActivityEvent[]>([]);
  const [ratings, setRatings] = useState<UserRating[]>([]);
  const [ratingsTotal, setRatingsTotal] = useState(0);
  const [favorites, setFavorites] = useState<PublicFavoriteItem[]>([]);
  const [favoritesTotal, setFavoritesTotal] = useState(0);
  const [overviewLoading, setOverviewLoading] = useState(true);

  // --- Dados das tabs (lazy, sob demanda) ---
  const [tabLoading, setTabLoading] = useState(false);
  const [tabActivity, setTabActivity] = useState<PublicActivityEvent[]>([]);
  const [tabActivityTotal, setTabActivityTotal] = useState(0);
  const [tabActivityPage, setTabActivityPage] = useState(1);
  const [tabActivityHasMore, setTabActivityHasMore] = useState(false);
  const [tabRatings, setTabRatings] = useState<UserRating[]>([]);
  const [tabRatingsTotal, setTabRatingsTotal] = useState(0);
  const [tabRatingsPage, setTabRatingsPage] = useState(1);
  const [tabRatingsHasMore, setTabRatingsHasMore] = useState(false);
  const [tabFavorites, setTabFavorites] = useState<PublicFavoriteItem[]>([]);
  const [tabFavoritesTotal, setTabFavoritesTotal] = useState(0);
  const [tabFavoritesPage, setTabFavoritesPage] = useState(1);
  const [tabFavoritesHasMore, setTabFavoritesHasMore] = useState(false);
  const [tabFollowing, setTabFollowing] = useState<UserSearchResult[]>([]);
  const [tabFollowingTotal, setTabFollowingTotal] = useState(0);
  const [tabFollowingPage, setTabFollowingPage] = useState(1);
  const [tabFollowingHasMore, setTabFollowingHasMore] = useState(false);
  const [tabFollowers, setTabFollowers] = useState<UserSearchResult[]>([]);
  const [tabFollowersTotal, setTabFollowersTotal] = useState(0);
  const [tabFollowersPage, setTabFollowersPage] = useState(1);
  const [tabFollowersHasMore, setTabFollowersHasMore] = useState(false);
  const [followLoadingMore, setFollowLoadingMore] = useState(false);
  const [followLoadError, setFollowLoadError] = useState("");
  const [collectionStatus, setCollectionStatus] = useState<WatchStatus | "ALL">(
    "ALL",
  );
  const [tabList, setTabList] = useState<PublicAnimeListItem[]>([]);
  const [tabListTotal, setTabListTotal] = useState(0);
  const [tabListPage, setTabListPage] = useState(1);
  const [tabListHasMore, setTabListHasMore] = useState(false);
  const [tabGacha, setTabGacha] = useState<GachaPull[]>([]);
  const [tabGachaTotal, setTabGachaTotal] = useState(0);
  const [tabGachaValue, setTabGachaValue] = useState(0);
  // undefined = backend ainda não mandou o campo; ProfileGacha cai para o
  // totalValue legado em vez de exibir 0 errado.
  const [tabGachaRankPoints, setTabGachaRankPoints] = useState<
    number | undefined
  >(undefined);
  const [tabGachaGlobalPoints, setTabGachaGlobalPoints] = useState<
    number | undefined
  >(undefined);
  const [tabGachaMedals, setTabGachaMedals] = useState<
    Array<{ id: string; name: string; version: number }>
  >([]);
  const [tabGachaPage, setTabGachaPage] = useState(1);
  const [tabGachaHasMore, setTabGachaHasMore] = useState(false);
  const [tabGachaPrivate, setTabGachaPrivate] = useState(false);
  const [featuredCard, setFeaturedCard] = useState<GachaFeatured | null>(null);
  const [profileShowcase, setProfileShowcase] =
    useState<GachaProfileShowcase | null>(null);
  const [discordCopied, setDiscordCopied] = useState(false);
  const [discordNotice, setDiscordNotice] = useState("");
  const discordTimerRef = useRef<number | null>(null);
  const discordTokenRef = useRef(0);

  function clearDiscordTimer() {
    if (discordTimerRef.current !== null) {
      window.clearTimeout(discordTimerRef.current);
      discordTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      discordTokenRef.current += 1;
      clearDiscordTimer();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      // Navegação entre perfis reusa este componente (mesma rota, outro
      // userName): zera a visão geral para nunca mostrar dados do perfil
      // anterior (ex.: carta destaque de outro usuário) enquanto resolve.
      setError(false);
      setOverviewLoading(true);
      setList([]);
      setListTotal(0);
      setActivity([]);
      setRatings([]);
      setRatingsTotal(0);
      setFavorites([]);
      setFavoritesTotal(0);
      setFeaturedCard(null);
      setProfileShowcase(null);
      setTabActivity([]);
      setTabActivityTotal(0);
      setTabActivityPage(1);
      setTabActivityHasMore(false);
      setTabRatings([]);
      setTabRatingsTotal(0);
      setTabRatingsPage(1);
      setTabRatingsHasMore(false);
      setTabFavorites([]);
      setTabFavoritesTotal(0);
      setTabFavoritesPage(1);
      setTabFavoritesHasMore(false);
      setTabFollowing([]);
      setTabFollowingTotal(0);
      setTabFollowingPage(1);
      setTabFollowingHasMore(false);
      setTabFollowers([]);
      setTabFollowersTotal(0);
      setTabFollowersPage(1);
      setTabFollowersHasMore(false);
      setFollowLoadingMore(false);
      setFollowLoadError("");
      discordTokenRef.current += 1;
      clearDiscordTimer();
      setDiscordCopied(false);
      setDiscordNotice("");
      setCollectionStatus("ALL");
      setTabList([]);
      setTabListTotal(0);
      setTabListPage(1);
      setTabListHasMore(false);
      setTabGacha([]);
      setTabGachaTotal(0);
      setTabGachaValue(0);
      setTabGachaRankPoints(undefined);
      setTabGachaGlobalPoints(undefined);
      setTabGachaMedals([]);
      setTabGachaPage(1);
      setTabGachaHasMore(false);
      setTabGachaPrivate(false);
      setTabLoading(false);
      setActiveTab("overview");
      try {
        const { userName } = params;
        if (!userName) throw new Error("missing userName");
        const prof = await api.getPublicProfile(userName);
        if (cancelled) return;
        setProfile(prof);
        // URL canônica: /users/:userName.
        if (prof.userName && prof.userName !== userName) {
          router.replace(`/usuarios/${prof.userName}`);
        }

        // Visão geral em paralelo — sem cascata de requests.
        const uid = prof.id;
        const [l, a, r, f, featured, showcase] = await Promise.all([
          api.getUserAnimeList(uid, 1, 100),
          api.getUserActivity(uid, 1, 8),
          api.getUserRatings(uid, 1, 4),
          api.getUserFavorites(uid, 1, 12),
          api.gachaPublicFeatured(uid).catch(() => null),
          api.gachaProfileShowcase(uid).catch(() => null),
        ]);
        if (cancelled) return;
        setFeaturedCard(featured);
        setProfileShowcase(showcase);
        setList(l.data ?? []);
        setListTotal(l.meta?.total ?? 0);
        setActivity(a.data ?? []);
        setRatings(r.data ?? []);
        setRatingsTotal(r.meta?.total ?? 0);
        setFavorites(f.data ?? []);
        setFavoritesTotal(f.meta?.total ?? 0);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setOverviewLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
      discordTokenRef.current += 1;
      clearDiscordTimer();
    };
  }, [params, router]);

  // Os parâmetros do Next sincronizam o histórico entre a aba e a paginação.
  // Cliques atualizam activeTab diretamente; ignoramos essa mesma URL na
  // sincronização para ?tab= legado não sobrescrever a aba escolhida.
  const lastHandledSearch = useRef<string | null>(null);
  useEffect(() => {
    function syncTabFromHistory() {
      const tab = new URLSearchParams(window.location.search).get("tab");
      setActiveTab(
        tab && Object.prototype.hasOwnProperty.call(TAB_ALIASES, tab)
          ? TAB_ALIASES[tab]
          : "overview",
      );
    }
    window.addEventListener("popstate", syncTabFromHistory);
    return () => window.removeEventListener("popstate", syncTabFromHistory);
  }, []);

  useEffect(() => {
    const query = searchParams.toString();
    // Next updates useSearchParams after the native history event; ignore its
    // previous snapshot until it matches the current browser URL.
    if (query !== new URLSearchParams(window.location.search).toString()) return;
    const searchKey = `${profile?.id ?? ""}\u0000${query}`;
    if (lastHandledSearch.current === searchKey) return;
    lastHandledSearch.current = searchKey;
    const tab = new URLSearchParams(query).get("tab");
    setActiveTab(
      tab && Object.prototype.hasOwnProperty.call(TAB_ALIASES, tab)
        ? TAB_ALIASES[tab]
        : "overview",
    );
  }, [searchParams, profile?.id]);

  // A aba ativa precisa de dados, venha de clique, de popstate ou da URL no
  // mount — um ?tab= compartilhado abriria vazio sem isto. A wishlist é a
  // exceção: carrega no useGachaWishlist ao montar o ProfileWishlist, então
  // aqui ensureTab("wishlist") só alterna o tabLoading. ensureTab é recriado
  // a cada render, então a versão corrente fica num ref e o efeito não é
  // reagendado; os guards internos dele (lista vazia) evitam refetch.
  const ensureTabRef = useRef(ensureTab);
  useEffect(() => {
    ensureTabRef.current = ensureTab;
  });

  useEffect(() => {
    if (!profile || activeTab === "overview") return;
    void ensureTabRef.current(activeTab);
  }, [profile, activeTab]);

  useEffect(() => {
    if (activeTab === "overview") return;
    const reduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    document
      .getElementById("profile-content")
      ?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [activeTab]);

  const watching = useMemo(
    () => list.filter((i) => i.status === "WATCHING"),
    [list],
  );
  const taste = useMemo(() => buildTaste(list), [list]);

  if (error) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-16 text-center">
        <h1 className="font-display text-display-lg text-mist">
          Perfil não encontrado.
        </h1>
      </div>
    );
  }

  if (!profile) {
    return <ProfileSkeleton />;
  }

  const displayName = profile.name?.trim() || profile.userName || "Usuário";

  async function loadMoreActivity() {
    const next = tabActivityPage + 1;
    try {
      const res = await api.getUserActivity(profile!.id, next, LIMIT);
      setTabActivity((prev) => [...prev, ...(res.data ?? [])]);
      setTabActivityPage(next);
      setTabActivityHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {}
  }

  async function loadMoreRatings() {
    const next = tabRatingsPage + 1;
    try {
      const res = await api.getUserRatings(profile!.id, next, LIMIT);
      setTabRatings((prev) => [...prev, ...(res.data ?? [])]);
      setTabRatingsPage(next);
      setTabRatingsHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {}
  }

  async function loadMoreFavorites() {
    const next = tabFavoritesPage + 1;
    try {
      const res = await api.getUserFavorites(profile!.id, next, LIMIT);
      setTabFavorites((prev) => [...prev, ...(res.data ?? [])]);
      setTabFavoritesPage(next);
      setTabFavoritesHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {}
  }

  async function loadMoreFollowing() {
    if (followLoadingMore) return;
    const next = tabFollowingPage + 1;
    setFollowLoadingMore(true);
    setFollowLoadError("");
    try {
      const res = await api.getFollowingForUser(profile!.id, next, LIMIT);
      setTabFollowing((prev) => [...prev, ...(res.data ?? [])]);
      setTabFollowingPage(next);
      setTabFollowingHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {
      setFollowLoadError("Não foi possível carregar mais usuários.");
    } finally {
      setFollowLoadingMore(false);
    }
  }

  async function loadMoreFollowers() {
    if (followLoadingMore) return;
    const next = tabFollowersPage + 1;
    setFollowLoadingMore(true);
    setFollowLoadError("");
    try {
      const res = await api.getFollowers(profile!.id, next, LIMIT);
      setTabFollowers((prev) => [...prev, ...(res.data ?? [])]);
      setTabFollowersPage(next);
      setTabFollowersHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {
      setFollowLoadError("Não foi possível carregar mais seguidores.");
    } finally {
      setFollowLoadingMore(false);
    }
  }

  async function loadMoreList() {
    const next = tabListPage + 1;
    try {
      // Respeita o filtro de status ativo — o servidor filtra e pagina.
      const res = await api.getUserAnimeList(
        profile!.id,
        next,
        LIMIT,
        collectionStatus === "ALL" ? undefined : collectionStatus,
      );
      setTabList((prev) => [...prev, ...(res.data ?? [])]);
      setTabListPage(next);
      setTabListHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {}
  }

  async function loadMoreGacha() {
    const next = tabGachaPage + 1;
    try {
      const res = await api.gachaCollection(profile!.id, next, LIMIT);
      setTabGacha((prev) => [...prev, ...(res.data ?? [])]);
      setTabGachaPage(next);
      setTabGachaHasMore(next < (res.meta?.totalPages ?? 1));
    } catch {}
  }

  // Abas carregam sob demanda (primeira ativação), reutilizando os dados
  // da visão geral quando possível — sem requests duplicados.
  async function ensureTab(tab: ProfileTab) {
    if (!profile) return;
    setTabLoading(true);
    try {
      if (tab === "activity" && tabActivity.length === 0) {
        const res = await api.getUserActivity(profile.id, 1, LIMIT);
        setTabActivity(res.data ?? []);
        setTabActivityTotal(res.meta?.total ?? 0);
        setTabActivityPage(1);
        setTabActivityHasMore(1 < (res.meta?.totalPages ?? 1));
      }
      if (tab === "ratings" && tabRatings.length === 0) {
        const res = await api.getUserRatings(profile.id, 1, LIMIT);
        setTabRatings(res.data ?? []);
        setTabRatingsTotal(res.meta?.total ?? 0);
        setTabRatingsPage(1);
        setTabRatingsHasMore(1 < (res.meta?.totalPages ?? 1));
      }
      if (tab === "favorites" && tabFavorites.length === 0) {
        const res = await api.getUserFavorites(profile.id, 1, LIMIT);
        setTabFavorites(res.data ?? []);
        setTabFavoritesTotal(res.meta?.total ?? 0);
        setTabFavoritesPage(1);
        setTabFavoritesHasMore(1 < (res.meta?.totalPages ?? 1));
      }
      if (tab === "collection" && tabList.length === 0) {
        const res = await api.getUserAnimeList(
          profile.id,
          1,
          LIMIT,
          collectionStatus === "ALL" ? undefined : collectionStatus,
        );
        setTabList(res.data ?? []);
        setTabListTotal(res.meta?.total ?? 0);
        setTabListPage(1);
        setTabListHasMore(1 < (res.meta?.totalPages ?? 1));
      }
      if (tab === "gacha" && tabGacha.length === 0 && !tabGachaPrivate) {
        try {
          const res = await api.gachaCollection(profile.id, 1, LIMIT);
          setTabGacha(res.data ?? []);
          setTabGachaTotal(res.stats?.total ?? 0);
          setTabGachaValue(res.stats?.totalValue ?? 0);
          setTabGachaRankPoints(res.stats?.rankPoints);
          setTabGachaGlobalPoints(res.stats?.globalPoints);
          setTabGachaMedals(res.stats?.medals ?? []);
          setTabGachaPage(1);
          setTabGachaHasMore(1 < (res.meta?.totalPages ?? 1));
        } catch (err) {
          if (err instanceof ApiError && err.statusCode === 403) {
            setTabGachaPrivate(true);
          }
        }
      }
      if (tab === "following" && tabFollowing.length === 0) {
        const res = await api.getFollowingForUser(profile.id, 1, LIMIT);
        setTabFollowing(res.data ?? []);
        setTabFollowingTotal(res.meta?.total ?? 0);
        setTabFollowingPage(1);
        setTabFollowingHasMore(1 < (res.meta?.totalPages ?? 1));
      }
      if (tab === "followers" && tabFollowers.length === 0) {
        const res = await api.getFollowers(profile.id, 1, LIMIT);
        setTabFollowers(res.data ?? []);
        setTabFollowersTotal(res.meta?.total ?? 0);
        setTabFollowersPage(1);
        setTabFollowersHasMore(1 < (res.meta?.totalPages ?? 1));
      }
    } catch {
      // falha silenciosa — a tab mostra o estado vazio
    } finally {
      setTabLoading(false);
    }
  }

  async function handleCollectionStatus(s: WatchStatus | "ALL") {
    setCollectionStatus(s);
    if (!profile) return;
    setTabLoading(true);
    try {
      const res = await api.getUserAnimeList(
        profile.id,
        1,
        LIMIT,
        s === "ALL" ? undefined : s,
      );
      setTabList(res.data ?? []);
      setTabListTotal(res.meta?.total ?? 0);
      setTabListPage(1);
      setTabListHasMore(1 < (res.meta?.totalPages ?? 1));
    } catch {
      // falha silenciosa
    } finally {
      setTabLoading(false);
    }
  }

  // Só a wishlist é profunda e paginada, então é a única que viaja na URL.
  // Qualquer outra aba limpa tab/cardsPage/setsPage: um ?tab= remanescente
  // voltaria a activá-la no próximo popstate.
  function handleNavigate(tab: ProfileTab) {
    const url = new URL(window.location.href);
    if (tab === "wishlist") url.searchParams.set("tab", "wishlist");
    else {
      url.searchParams.delete("tab");
      url.searchParams.delete("cardsPage");
      url.searchParams.delete("setsPage");
    }
    const href = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    lastHandledSearch.current = `${profile?.id ?? ""}\u0000${url.searchParams.toString()}`;
    // Clicar na aba já ativa não gera entrada nova: um Back que só repete a
    // mesma URL parece quebrado.
    if (href !== current) {
      window.history.pushState(null, "", href);
    }
    // O carregamento sob demanda sai do efeito abaixo, que dispara no clique,
    // no popstate e na restauração pela URL. Só o re-click na aba ativa
    // depende daqui: setActiveTab não muda o estado e o efeito não roda, mas
    // as abas engolim falha em silêncio e precisam de uma segunda tentativa.
    if (tab === activeTab) void ensureTab(tab);
    setActiveTab(tab);
  }

  const discordUserId = profile.discordUserId?.trim() || "";
  const discordUsername = profile.discordUsername?.trim() || "";

  function handleCopyDiscord() {
    if (!discordUsername) return;
    if (!navigator.clipboard?.writeText) {
      setDiscordCopied(false);
      setDiscordNotice("Copie manualmente o usuário do Discord.");
      return;
    }
    const token = discordTokenRef.current;
    navigator.clipboard
      .writeText(discordUsername)
      .then(() => {
        if (discordTokenRef.current !== token) return;
        setDiscordCopied(true);
        setDiscordNotice("Usuário do Discord copiado.");
        clearDiscordTimer();
        discordTimerRef.current = window.setTimeout(() => {
          if (discordTokenRef.current !== token) return;
          setDiscordCopied(false);
          setDiscordNotice("");
          discordTimerRef.current = null;
        }, 2000);
      })
      .catch(() => {
        if (discordTokenRef.current !== token) return;
        setDiscordCopied(false);
        setDiscordNotice("Não foi possível copiar o usuário do Discord.");
      });
  }

  const displayDiscord = shouldShowDiscord(profile);

  return (
    <>
      <ProfileHero
        profile={profile}
        coverImage={profile.profileCover}
        featuredCard={featuredCard}
        featuredLoading={overviewLoading}
      />

      <ProfileShowcase showcase={profileShowcase} />

      <div id="profile-content" className="mx-auto max-w-shelf px-4 pb-16 pt-4">
        <ProfileStats counts={profile._count} onNavigate={handleNavigate} />
        {displayDiscord && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-body-sm text-mist">
            {discordUserId ? (
              <a
                className="inline-flex min-h-11 items-center gap-2 rounded border border-hairline bg-panel px-3 py-1.5 text-ice transition-colors hover:border-ice/60 hover:text-snow active:bg-ice/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none"
                href={`https://discord.com/users/${encodeURIComponent(discordUserId)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <DiscordIcon size={16} />
                <span>{discordUsername || "Discord"}</span>
                <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center gap-2 rounded border border-hairline bg-panel px-3 py-1.5 text-ice">
                <DiscordIcon size={16} />
                <span>{discordUsername}</span>
              </span>
            )}
            {discordUsername && (
              <button
                type="button"
                onClick={handleCopyDiscord}
                aria-pressed={discordCopied}
                aria-label={`Copiar usuário do Discord: ${discordUsername}`}
                className="btn-ghost min-h-11 cursor-pointer px-3 text-caption focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none"
              >
                {discordCopied ? "Copiado!" : "Copiar"}
              </button>
            )}
            <span
              role="status"
              aria-live="polite"
              className="text-caption text-ice empty:hidden"
            >
              {discordNotice}
            </span>
          </div>
        )}
        <Season key={profile.id} userId={profile.id} />

        <div className="mt-6">
          <ProfileNav active={activeTab} onNavigate={handleNavigate} />
        </div>

        <div className="mt-8">
          {activeTab === "overview" && (
            <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8">
              {/* Coluna de identidade */}
              <div className="space-y-10">
                <ProfileAbout profile={profile} />
                {taste.length > 0 && <ProfileTaste genres={taste} />}
              </div>

              {/* Coluna de atividade social */}
              <div className="space-y-10">
                {overviewLoading ? (
                  <OverviewSkeleton />
                ) : (
                  <>
                    <ProfileCurrentlyWatching items={watching} />
                    <ProfileActivity events={activity} userName={displayName} />
                    <ProfileRatings items={ratings} total={ratingsTotal} />
                    <ProfileFavorites
                      items={favorites}
                      total={favoritesTotal}
                    />
                  </>
                )}
              </div>
            </div>
          )}

          {activeTab === "activity" && (
            <ProfileActivity
              events={tabActivity}
              userName={displayName}
              title="Atividade"
              total={tabActivityTotal}
              loading={tabLoading && tabActivity.length === 0}
            >
              {tabActivityHasMore && (
                <button
                  type="button"
                  onClick={loadMoreActivity}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Carregar mais
                </button>
              )}
            </ProfileActivity>
          )}

          {activeTab === "ratings" && (
            <>
              <ProfileRatings items={tabRatings} total={tabRatings.length} />
              {tabRatingsHasMore && (
                <button
                  type="button"
                  onClick={loadMoreRatings}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Carregar mais
                </button>
              )}
            </>
          )}

          {activeTab === "favorites" && (
            <>
              <ProfileFavorites
                items={tabFavorites}
                total={tabFavorites.length}
              />
              {tabFavoritesHasMore && (
                <button
                  type="button"
                  onClick={loadMoreFavorites}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Carregar mais
                </button>
              )}
            </>
          )}

          {activeTab === "collection" && (
            <>
              <ProfileCollection
                items={tabList}
                total={tabListTotal}
                status={collectionStatus}
                onStatusChange={handleCollectionStatus}
                loading={tabLoading}
              />
              {tabListHasMore && !tabLoading && (
                <button
                  type="button"
                  onClick={loadMoreList}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Carregar mais
                </button>
              )}
            </>
          )}

          {activeTab === "gacha" && (
            <>
              <ProfileGacha
                items={tabGacha}
                total={tabGachaTotal}
                totalValue={tabGachaValue}
                rankPoints={tabGachaRankPoints}
                globalPoints={tabGachaGlobalPoints}
                medals={tabGachaMedals}
                isPrivate={tabGachaPrivate}
                loading={tabLoading && tabGacha.length === 0}
              />
              {tabGachaHasMore && !tabLoading && !tabGachaPrivate && (
                <button
                  type="button"
                  onClick={loadMoreGacha}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Carregar mais
                </button>
              )}
            </>
          )}

          {activeTab === "wishlist" && (
            <ProfileWishlist userId={profile.id} />
          )}

          {activeTab === "likes" && <Likes key={profile.id} id={profile.id} />}
          {activeTab === "lists" && (
            <ProfileLists userName={profile.userName || profile.id} />
          )}

          {activeTab === "following" && (
            <ProfileFollowList
              title="Seguindo"
              emptyText="Esta pessoa não segue ninguém ainda."
              users={tabFollowing}
              total={tabFollowingTotal}
              loading={tabLoading && tabFollowing.length === 0}
              error={followLoadError}
            >
              {tabFollowingHasMore && (
                <button
                  type="button"
                  onClick={loadMoreFollowing}
                  disabled={followLoadingMore}
                  aria-busy={followLoadingMore}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none"
                >
                  {followLoadingMore ? "Carregando…" : "Carregar mais"}
                </button>
              )}
            </ProfileFollowList>
          )}

          {activeTab === "followers" && (
            <ProfileFollowList
              title="Seguidores"
              emptyText="Ninguém segue esta pessoa ainda."
              users={tabFollowers}
              total={tabFollowersTotal}
              loading={tabLoading && tabFollowers.length === 0}
              error={followLoadError}
            >
              {tabFollowersHasMore && (
                <button
                  type="button"
                  onClick={loadMoreFollowers}
                  disabled={followLoadingMore}
                  aria-busy={followLoadingMore}
                  className="btn-ghost mt-4 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none"
                >
                  {followLoadingMore ? "Carregando…" : "Carregar mais"}
                </button>
              )}
            </ProfileFollowList>
          )}
        </div>
      </div>
    </>
  );
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-shelf px-4 py-16" aria-busy="true">
      <div className="skeleton h-56 w-full" />
      <div className="mt-6 flex items-center gap-4">
        <div className="skeleton h-24 w-24 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-4 w-32" />
        </div>
      </div>
      <div className="mt-8 grid grid-cols-2 gap-px bg-hairline sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton h-20" />
        ))}
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
      <div className="skeleton h-28" />
    </div>
  );
}
