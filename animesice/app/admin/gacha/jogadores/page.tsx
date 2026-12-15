"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/components/common/ToastProvider";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { SearchField } from "@/components/ui/SearchField";
import { GachaAdminTabs } from "@/components/admin/GachaAdminTabs";
import { GACHA_FOILS, GACHA_TIERS } from "@/components/gacha/GachaCard";
import type {
  AdminGachaCard,
  GachaPointsAdjustmentAction,
  GachaPointsAdjustmentTarget,
  GachaPull,
} from "@/types";

/** Extraído do antigo workspace "users" do monolito /admin/gacha. */
export default function AdminGachaJogadoresPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isSuperAdmin = user?.role === "SUPERADMIN";

  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<
    {
      id: string;
      email: string;
      name: string | null;
      userName: string | null;
    }[]
  >([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [userCards, setUserCards] = useState<GachaPull[]>([]);
  const [userCardsMeta, setUserCardsMeta] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [userPage, setUserPage] = useState(1);
  const [userCardsVersion, setUserCardsVersion] = useState(0);
  const [grantSearch, setGrantSearch] = useState("");
  const [grantCards, setGrantCards] = useState<AdminGachaCard[]>([]);
  // Qualidade (raridade) e foil escolhidos pelo admin; vazio = aleatório.
  const [grantMode, setGrantMode] = useState<"card" | "random">("card");
  const [grantRarity, setGrantRarity] = useState("");
  const [grantFoil, setGrantFoil] = useState("");
  const [grantCondition, setGrantCondition] = useState("");
  const [granting, setGranting] = useState(false);
  const [pointsBalance, setPointsBalance] = useState<{
    rankPoints: number;
    globalPoints: number;
  } | null>(null);
  const [pointsAmount, setPointsAmount] = useState("");
  const [pointsTarget, setPointsTarget] =
    useState<GachaPointsAdjustmentTarget>("BOTH");
  const [pointsReason, setPointsReason] = useState("");
  const [pointsSaving, setPointsSaving] = useState(false);
  // Erro próprio do bloco de pontos: não briga com o `error` das cartas/busca.
  const [pointsError, setPointsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const SEARCH_DEBOUNCE_MS = 250;
  const userSearchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userSearchRequest = useRef(0);
  const grantSearchRequest = useRef(0);

  /** A qualidade escolhida filtra a busca da carta específica. */
  const visibleGrantCards = grantRarity
    ? grantCards.filter((card) => card.rarity === grantRarity)
    : grantCards;

  function loadUserCards(id: string, page = 1) {
    setUserCards([]);
    setUserCardsMeta({ page, totalPages: 1, total: 0 });
    setSelectedUser(id);
    setUserPage(page);
    setUserCardsVersion((v) => v + 1);
    // Trocar de usuário limpa o formulário de pontos; paginar as cartas do
    // mesmo usuário mantém o saldo já carregado em tela.
    if (id !== selectedUser) {
      setPointsBalance(null);
      setPointsAmount("");
      setPointsReason("");
      setPointsTarget("BOTH");
      setPointsError(null);
    }
  }

  function onUserSearch(value: string) {
    setUserSearch(value);
    if (userSearchDebounce.current) clearTimeout(userSearchDebounce.current);
    if (value.trim().length < 2) {
      setUserResults([]);
      return;
    }
    const requestId = ++userSearchRequest.current;
    userSearchDebounce.current = setTimeout(() => {
      api
        .adminListUsers(1, 10, value.trim())
        .then((res) => {
          if (requestId === userSearchRequest.current) setUserResults(res.data);
        })
        .catch((e) => {
          if (requestId !== userSearchRequest.current) return;
          setError(
            e instanceof ApiError ? e.message : "Erro ao buscar usuários.",
          );
        });
    }, SEARCH_DEBOUNCE_MS);
  }

  useEffect(() => {
    if (!selectedUser) return;
    let cancelled = false;
    setError(null);
    api
      .adminListUserCards(selectedUser, userPage)
      .then((res) => {
        if (cancelled) return;
        setUserCards(res.data);
        setUserCardsMeta({
          page: res.meta.page,
          totalPages: res.meta.totalPages,
          total: res.meta.total,
        });
      })
      .catch((e) => {
        if (!cancelled)
          setError(
            e instanceof ApiError ? e.message : "Erro ao carregar cartas.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUser, userPage, userCardsVersion]);

  useEffect(() => {
    if (!selectedUser) return;
    let cancelled = false;
    api
      .adminGetGachaPoints(selectedUser)
      .then((res) => {
        if (!cancelled) {
          setPointsBalance({
            rankPoints: res.rankPoints ?? 0,
            globalPoints: res.globalPoints ?? 0,
          });
        }
      })
      .catch((e) => {
        if (!cancelled)
          setPointsError(
            e instanceof ApiError ? e.message : "Erro ao carregar pontos do usuário.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUser]);

  useEffect(() => {
    const query = grantSearch.trim();
    const requestId = ++grantSearchRequest.current;
    if (query.length < 2) {
      setGrantCards([]);
      return;
    }
    setGrantCards([]);
    const timer = setTimeout(() => {
      void api.adminListGachaCards(1, 20, query, undefined, undefined, "ACTIVE")
        .then((res) => {
          if (requestId === grantSearchRequest.current) setGrantCards(res.data);
        })
        .catch((e) => {
          if (requestId === grantSearchRequest.current)
            setError(e instanceof ApiError ? e.message : "Erro ao buscar cartas.");
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [grantSearch]);

  async function removeCard(id: string) {
    if (!window.confirm("Excluir carta do usuário?")) return;
    try {
      await api.adminDeleteUserCard(id);
      setUserCardsVersion((v) => v + 1);
      toast("Carta removida do usuário.", "success");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao excluir carta.");
    }
  }

  async function resetRoll() {
    if (!selectedUser || !window.confirm("Resetar roll de hoje?")) return;
    try {
      await api.adminResetGachaRoll(selectedUser);
      toast("Roll diário resetado.", "success");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao resetar roll.");
    }
  }

  async function grantRouletteSpins() {
    if (!selectedUser) return;
    const raw = window.prompt("Quantos giros da roleta conceder ao jogador?", "1");
    if (!raw) return;
    const amount = Number.parseInt(raw, 10);
    if (!Number.isSafeInteger(amount) || amount === 0) {
      setError("Informe um número inteiro diferente de zero.");
      return;
    }
    const reason = window.prompt("Motivo da concessão:", "Concessão administrativa");
    if (!reason?.trim()) return;
    try {
      const res = await api.adminGrantRouletteSpins(selectedUser, {
        amount,
        reason: reason.trim(),
      });
      toast(`Giros atualizados. Saldo atual: ${res.rouletteSpins}.`, "success");
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Erro ao conceder giros da roleta.",
      );
    }
  }

  async function adjustPoints(action: GachaPointsAdjustmentAction) {
    if (!selectedUser || pointsSaving) return;
    const raw = pointsAmount.trim();
    if (!/^\d+$/.test(raw)) {
      setPointsError("Informe uma quantidade inteira positiva.");
      return;
    }
    const amount = Number(raw);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setPointsError("Informe uma quantidade inteira positiva.");
      return;
    }
    const reason = pointsReason.trim();
    if (!reason) {
      setPointsError("Motivo do ajuste é obrigatório.");
      return;
    }
    if (action === "REMOVE" && pointsBalance) {
      if (
        (pointsTarget === "RANK" || pointsTarget === "BOTH") &&
        amount > pointsBalance.rankPoints
      ) {
        setPointsError(
          `Saldo de rank insuficiente: ${pointsBalance.rankPoints} pts.`,
        );
        return;
      }
      if (
        (pointsTarget === "GLOBAL" || pointsTarget === "BOTH") &&
        amount > pointsBalance.globalPoints
      ) {
        setPointsError(
          `Global Points insuficientes: ${pointsBalance.globalPoints}.`,
        );
        return;
      }
    }
    const targetLabel =
      pointsTarget === "BOTH"
        ? "rank e Global Points"
        : pointsTarget === "RANK"
          ? "rank"
          : "Global Points";
    const verb = action === "GRANT" ? "Dar" : "Retirar";
    if (
      !window.confirm(
        `${verb} ${amount} pontos (${targetLabel}) ${action === "GRANT" ? "para" : "de"} o usuário selecionado?`,
      )
    )
      return;
    setPointsSaving(true);
    setPointsError(null);
    try {
      const res = await api.adminAdjustGachaPoints(selectedUser, {
        action,
        amount,
        target: pointsTarget,
        reason,
      });
      setPointsBalance({
        rankPoints: res.rankPoints ?? 0,
        globalPoints: res.globalPoints ?? 0,
      });
      setPointsAmount("");
      toast(
        `Pontos atualizados. Rank: ${res.rankPoints} pts · Global Points: ${res.globalPoints}.`,
        "success",
      );
    } catch (e) {
      setPointsError(
        e instanceof ApiError ? e.message : "Erro ao ajustar pontos.",
      );
    } finally {
      setPointsSaving(false);
    }
  }

  async function resetPoints() {
    if (!selectedUser || pointsSaving) return;
    const reason = pointsReason.trim();
    if (!reason) {
      setPointsError("Motivo do ajuste é obrigatório.");
      return;
    }
    if (
      !window.confirm(
        "Zerar rank e Global Points do usuário selecionado? As cartas e o valor delas ficam; só o placar volta a 0.",
      )
    )
      return;
    setPointsSaving(true);
    setPointsError(null);
    try {
      const res = await api.adminResetGachaPoints(selectedUser, reason);
      setPointsBalance({ rankPoints: 0, globalPoints: 0 });
      setPointsAmount("");
      setPointsReason("");
      toast(
        `Pontos zerados. Rank: 0 pts · Global Points: 0 (${res.cardsReset} cartas com rankedValue resetado).`,
        "success",
      );
    } catch (e) {
      setPointsError(
        e instanceof ApiError ? e.message : "Erro ao zerar pontos.",
      );
    } finally {
      setPointsSaving(false);
    }
  }

  async function grantCard(cardId: string) {
    if (!selectedUser || granting) return;
    const card = grantCards.find((item) => item.id === cardId);
    if (!card) return;
    if (!window.confirm(`Conceder “${card.name}” a este usuário?`)) return;
    setGranting(true);
    try {
      const pull = await api.adminGrantUserCard(selectedUser, {
        cardId,
        foil: grantFoil || undefined,
        condition: grantCondition || undefined,
      });
      setUserCardsVersion((v) => v + 1);
      toast(
        `Carta “${pull.card.name}” (${pull.card.rarity} · ${pull.foil}) concedida.`,
        "success",
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao conceder carta.");
    } finally {
      setGranting(false);
    }
  }

  /** Sorteio: o backend puxa uma carta ativa do pool (respeitando a qualidade). */
  async function grantRandomCard() {
    if (!selectedUser || granting) return;
    const quality = grantRarity ? ` da qualidade ${grantRarity}` : "";
    if (!window.confirm(`Sortear e conceder uma carta${quality}?`)) return;
    setGranting(true);
    try {
      const pull = await api.adminGrantUserCard(selectedUser, {
        random: true,
        rarity: grantRarity || undefined,
        foil: grantFoil || undefined,
        condition: grantCondition || undefined,
      });
      setUserCardsVersion((v) => v + 1);
      toast(
        `Sorteada “${pull.card.name}” (${pull.card.rarity} · ${pull.foil}).`,
        "success",
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao conceder carta.");
    } finally {
      setGranting(false);
    }
  }

  async function setCardValue(card: GachaPull, restore = false) {
    const raw = restore
      ? null
      : window.prompt(
          "Novo valor inteiro entre 0 e 1000000",
          String(card.value),
        );
    if (!restore && raw === null) return;
    const reasonPrompt = window.prompt("Motivo da alteração (mínimo 10 caracteres)");
    if (!reasonPrompt) return;
    try {
      await api.adminSetUserCardValue(card.id, {
        value: restore ? null : Number(raw),
        reason: reasonPrompt,
      });
      setUserCardsVersion((v) => v + 1);
      toast("Valor da carta ajustado.", "success");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao ajustar valor.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-display-xl text-snow">Jogadores do Gacha</h1>
          <p className="mt-1 text-body-sm text-mist">
            Inspecionar coleção, conceder cartas, resetar roll, gerenciar pontos e ajustar valores com override.
          </p>
        </div>
        <GachaAdminTabs current="/admin/gacha/jogadores" />
      </div>

      {error && (
        <div
          role="alert"
          className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          <button
            type="button"
            className="text-caption underline"
            onClick={() => setError(null)}
          >
            Fechar
          </button>
        </div>
      )}

      <section aria-labelledby="users-heading" className="border border-hairline bg-panel p-5 space-y-4">
        <div className="border-b border-hairline pb-3">
          <h2 id="users-heading" className="font-display text-display-lg text-snow">
            Gestão de Usuários & Cartas
          </h2>
          <p className="mt-1 text-body-sm text-mist">
            Buscar usuário para inspecionar cartas ganhas, resetar roll diário, ajustar valores com override ou conceder cartas manualmente.
          </p>
        </div>

        <SearchField
          placeholder="Buscar usuário por nome, username ou e-mail…"
          aria-label="Buscar usuário"
          value={userSearch}
          onChange={(e) => onUserSearch(e.target.value)}
          containerClassName="w-full max-w-xl"
        />

        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
          {userResults.map((userItem) => (
            <button
              key={userItem.id}
              type="button"
              className={`p-3 text-left border rounded transition-colors ${
                selectedUser === userItem.id
                  ? "border-ice bg-ice/10 text-snow"
                  : "border-hairline text-mist hover:text-snow hover:bg-white/5"
              }`}
              onClick={() => void loadUserCards(userItem.id, 1)}
            >
              <div className="font-medium truncate">
                {userItem.userName ?? userItem.name ?? "Sem nome"}
              </div>
              <div className="text-caption text-mist-soft truncate">{userItem.email}</div>
            </button>
          ))}
        </div>

        {selectedUser && (
          <div className="border-t border-hairline pt-4 space-y-3">
            <h3 className="font-display text-snow">Conceder carta</h3>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-caption text-mist" htmlFor="grant-mode">
                Origem
                <select
                  id="grant-mode"
                  className="field"
                  value={grantMode}
                  onChange={(e) => setGrantMode(e.target.value as "card" | "random")}
                >
                  <option value="card">Carta específica</option>
                  <option value="random">Sortear carta do pool</option>
                </select>
              </label>

              <label className="grid gap-1 text-caption text-mist" htmlFor="grant-rarity">
                Qualidade (raridade)
                <select
                  id="grant-rarity"
                  className="field"
                  value={grantRarity}
                  onChange={(e) => setGrantRarity(e.target.value)}
                >
                  <option value="">Aleatória</option>
                  {GACHA_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-caption text-mist" htmlFor="grant-foil">
                Foil
                <select
                  id="grant-foil"
                  className="field"
                  value={grantFoil}
                  onChange={(e) => setGrantFoil(e.target.value)}
                >
                  <option value="">Aleatório (pesos da config)</option>
                  {GACHA_FOILS.map((foil) => (
                    <option key={foil} value={foil}>
                      {foil}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-caption text-mist" htmlFor="grant-condition">
                Condition
                <select
                  id="grant-condition"
                  className="field"
                  value={grantCondition}
                  onChange={(e) => setGrantCondition(e.target.value)}
                >
                  <option value="">Aleatória</option>
                  {["POOR", "PLAYED", "EX", "NM", "MINT"].map((condition) => (
                    <option key={condition} value={condition}>{condition}</option>
                  ))}
                </select>
              </label>
            </div>

            {grantMode === "random" ? (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  className="admin-tab min-h-11 text-ice border-ice/30"
                  disabled={granting}
                  onClick={() => void grantRandomCard()}
                >
                  {granting ? "Concedendo…" : "Sortear e conceder"}
                </button>
                <p className="text-caption text-mist">
                  A carta vem aleatória do pool
                  {grantRarity ? ` (apenas ${grantRarity})` : ""}; o foil{" "}
                  {grantFoil ? `saque ${grantFoil}` : "é sorteado pelos pesos da config"}.
                </p>
              </div>
            ) : (
              <>
                <SearchField
                  placeholder="Buscar carta ativa por nome…"
                  aria-label="Buscar carta para conceder"
                  value={grantSearch}
                  onChange={(e) => setGrantSearch(e.target.value)}
                  containerClassName="w-full max-w-xl"
                />
                {grantSearch.trim().length < 2 ? (
                  <p className="text-caption text-mist">Digite pelo menos 2 caracteres.</p>
                ) : visibleGrantCards.length ? (
                  <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleGrantCards.map((card) => (
                      <li key={card.id} className="flex items-center justify-between gap-3 border border-hairline p-3">
                        <span className="min-w-0 truncate text-body-sm text-snow">
                          {card.name} <span className="text-mist">· {card.rarity}</span>
                        </span>
                        <button
                          type="button"
                          className="admin-tab min-h-11 shrink-0 text-caption text-ice border-ice/30"
                          disabled={granting}
                          onClick={() => void grantCard(card.id)}
                        >
                          Conceder
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-caption text-mist">
                    Nenhuma carta ativa encontrada
                    {grantRarity ? ` com qualidade ${grantRarity}` : ""}.
                  </p>
                )}
                {grantRarity && (
                  <p className="text-caption text-mist">
                    A qualidade escolhida filtra a busca; a carta concedida
                    mantém a própria qualidade.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {selectedUser && (
          <div className="mt-6 border-t border-hairline pt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="admin-tab"
                  onClick={() => void resetRoll()}
                >
                  Resetar Roll Diário
                </button>
                <button
                  type="button"
                  className="admin-tab"
                  onClick={() => void grantRouletteSpins()}
                >
                  Conceder Giros da Roleta
                </button>
              </div>

              <p className="font-mono text-caption text-mist">
                {userCardsMeta.total} cartas · página {userCardsMeta.page} de {userCardsMeta.totalPages}
              </p>
            </div>

            <div className="border border-hairline p-4 space-y-3">
              <h3 className="font-display text-snow">Pontos do gacha</h3>
              <p className="text-body-sm text-mist" aria-live="polite">
                Rank:{" "}
                <strong className="text-snow">
                  {pointsBalance ? `${pointsBalance.rankPoints} pts` : "—"}
                </strong>{" "}
                · Global Points:{" "}
                <strong className="text-snow">
                  {pointsBalance ? pointsBalance.globalPoints : "—"}
                </strong>
              </p>

              <div className="grid gap-3 sm:grid-cols-3">
                <label
                  className="grid gap-1 text-caption text-mist"
                  htmlFor="points-target"
                >
                  Contadores
                  <select
                    id="points-target"
                    className="field"
                    value={pointsTarget}
                    disabled={pointsSaving}
                    onChange={(e) =>
                      setPointsTarget(
                        e.target.value as GachaPointsAdjustmentTarget,
                      )
                    }
                  >
                    <option value="BOTH">Ambos (rank + Global Points)</option>
                    <option value="RANK">Só rank</option>
                    <option value="GLOBAL">Só Global Points</option>
                  </select>
                </label>

                <label
                  className="grid gap-1 text-caption text-mist"
                  htmlFor="points-amount"
                >
                  Quantidade
                  <input
                    id="points-amount"
                    className="field"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    placeholder="Ex.: 100"
                    value={pointsAmount}
                    disabled={pointsSaving}
                    onChange={(e) => setPointsAmount(e.target.value)}
                  />
                </label>

                <label
                  className="grid gap-1 text-caption text-mist"
                  htmlFor="points-reason"
                >
                  Motivo
                  <input
                    id="points-reason"
                    className="field"
                    type="text"
                    maxLength={280}
                    placeholder="Registrado no log do ajuste"
                    value={pointsReason}
                    disabled={pointsSaving}
                    onChange={(e) => setPointsReason(e.target.value)}
                  />
                </label>
              </div>

              <p className="text-caption text-mist">
                “Ambos” soma/diminui nos dois contadores; retirar nunca deixa
                o saldo abaixo de 0. Cada ajuste é registrado com admin,
                usuário, quantidade e motivo. “Zerar pontos” usa o mesmo
                campo Motivo e volta rank e Global Points a 0.
              </p>

              {pointsError && (
                <p role="alert" className="text-body-sm text-signal">
                  {pointsError}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="admin-tab min-h-11 text-ice border-ice/30"
                  disabled={pointsSaving}
                  onClick={() => void adjustPoints("GRANT")}
                >
                  Dar pontos
                </button>
                <button
                  type="button"
                  className="admin-tab min-h-11 text-signal border-signal/30"
                  disabled={pointsSaving}
                  onClick={() => void adjustPoints("REMOVE")}
                >
                  Retirar pontos
                </button>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">
                <button
                  type="button"
                  className="admin-tab min-h-11 text-signal border-signal/30"
                  disabled={pointsSaving}
                  onClick={() => void resetPoints()}
                >
                  Zerar pontos do usuário
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {userCards.map((pull) => (
                <div
                  key={pull.id}
                  className="flex flex-col gap-2 border border-hairline p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-snow font-medium">
                      {pull.card.name}
                    </span>
                    <span className="ml-2 text-caption text-mist">
                      {pull.card.rarity} · {pull.value} pts
                      {pull.valueOverride !== null && pull.valueOverride !== undefined
                        ? " · (override ativo)"
                        : ""}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 sm:flex-none">
                    {isSuperAdmin && (
                      <>
                        <button
                          type="button"
                          className="admin-tab text-caption"
                          onClick={() => void setCardValue(pull)}
                        >
                          Ajustar Valor
                        </button>
                        {pull.valueOverride !== null && pull.valueOverride !== undefined && (
                          <button
                            type="button"
                            className="admin-tab text-caption"
                            onClick={() => void setCardValue(pull, true)}
                          >
                            Restaurar
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      className="admin-tab text-caption text-signal border-signal/30"
                      onClick={() => void removeCard(pull.id)}
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <PaginationControls
              page={userCardsMeta.page}
              totalPages={userCardsMeta.totalPages}
              onPageChange={(target) => void loadUserCards(selectedUser, target)}
              label="Paginação das cartas do usuário"
            />
          </div>
        )}
      </section>
    </div>
  );
}
