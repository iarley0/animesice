"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  request,
  type AdblockMode,
  type AdminVipOrderItem,
  type AdminVipSubscriberItem,
  type VipAdminSummary,
  type VipConfig,
  type VipOrderStatus,
  type VipPackageItem,
} from "@/lib/api";
import { formatBrlCents } from "@/features/vip/logic";

type OrdersListResult = {
  data: AdminVipOrderItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};

type SubscribersListResult = {
  data: AdminVipSubscriberItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
};

const ORDER_STATUSES: Array<"" | VipOrderStatus> = [
  "",
  "PENDING",
  "PAID",
  "EXPIRED",
  "CANCELLED",
  "REVERSED",
];

function PackageRow({
  pkg,
  onSave,
}: {
  pkg: VipPackageItem;
  onSave: (
    id: string,
    patch: {
      label: string;
      durationDays: number;
      priceCents: number;
      active: boolean;
    },
  ) => Promise<void>;
}) {
  const [label, setLabel] = useState(pkg.label);
  const [durationDays, setDurationDays] = useState(pkg.durationDays);
  const [priceCents, setPriceCents] = useState(pkg.priceCents);
  const [active, setActive] = useState(Boolean(pkg.active));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLabel(pkg.label);
    setDurationDays(pkg.durationDays);
    setPriceCents(pkg.priceCents);
    setActive(Boolean(pkg.active));
  }, [pkg]);

  async function save() {
    setSaving(true);
    try {
      await onSave(pkg.id, { label, durationDays, priceCents, active });
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-t border-hairline">
      <td className="p-3 font-mono text-xs text-mist">{pkg.code}</td>
      <td className="p-3">
        <input
          aria-label={`Nome do pacote ${pkg.code}`}
          className="min-h-11 w-full border border-mist/30 bg-ink px-2"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </td>
      <td className="p-3">
        <input
          aria-label={`Dias do pacote ${pkg.code}`}
          type="number"
          min={1}
          max={365}
          className="min-h-11 w-24 border border-mist/30 bg-ink px-2"
          value={durationDays}
          onChange={(e) => setDurationDays(Number(e.target.value))}
        />
      </td>
      <td className="p-3">
        <input
          aria-label={`Preço em centavos do pacote ${pkg.code}`}
          type="number"
          min={100}
          className="min-h-11 w-28 border border-mist/30 bg-ink px-2"
          value={priceCents}
          onChange={(e) => setPriceCents(Number(e.target.value))}
        />
        <span className="ml-2 text-xs text-mist">
          ({formatBrlCents(priceCents)})
        </span>
      </td>
      <td className="p-3">
        <label className="inline-flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Ativo
        </label>
      </td>
      <td className="p-3">
        <button
          type="button"
          disabled={saving}
          onClick={() => void save()}
          className="min-h-11 border border-ice px-4 text-xs uppercase text-ice hover:bg-ice/10 disabled:opacity-50"
        >
          {saving ? "Salvando…" : "Salvar"}
        </button>
      </td>
    </tr>
  );
}

export default function AdminVipPage() {
  const [summary, setSummary] = useState<VipAdminSummary | null>(null);
  const [draft, setDraft] = useState<VipConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const [tab, setTab] = useState<"subscribers" | "orders">("subscribers");
  const [subFilter, setSubFilter] = useState<"active" | "expired" | "all">(
    "active",
  );
  const [subSearch, setSubSearch] = useState("");
  const [subPage, setSubPage] = useState(1);
  const [subscribers, setSubscribers] = useState<SubscribersListResult | null>(
    null,
  );

  const [orderStatus, setOrderStatus] = useState<"" | VipOrderStatus>("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderPage, setOrderPage] = useState(1);
  const [orders, setOrders] = useState<OrdersListResult | null>(null);

  const [grantIdentifier, setGrantIdentifier] = useState("");
  const [grantDays, setGrantDays] = useState(30);
  const [grantReason, setGrantReason] = useState("");
  const [grantBusy, setGrantBusy] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const listAbortRef = useRef<AbortController | null>(null);

  const loadSummary = useCallback(async () => {
    const result = await request<VipAdminSummary>("/vip/admin/summary");
    setSummary(result);
    setDraft(result.config);
  }, []);

  const loadSubscribers = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const query = new URLSearchParams({
      page: String(subPage),
      limit: "20",
      filter: subFilter,
      search: subSearch,
    });
    try {
      const result = await request<SubscribersListResult>(
        `/vip/admin/subscribers?${query}`,
        { signal: controller.signal },
      );
      setSubscribers(result);
    } catch {
      /* abort or network error */
    }
  }, [subPage, subFilter, subSearch]);

  const loadOrders = useCallback(async () => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const query = new URLSearchParams({
      page: String(orderPage),
      limit: "20",
      search: orderSearch,
    });
    if (orderStatus) query.set("status", orderStatus);
    try {
      const result = await request<OrdersListResult>(
        `/vip/admin/orders?${query}`,
        { signal: controller.signal },
      );
      setOrders(result);
    } catch {
      /* abort or network error */
    }
  }, [orderPage, orderStatus, orderSearch]);

  useEffect(() => {
    void loadSummary().catch(() =>
      setError("Não foi possível carregar o resumo VIP."),
    );
  }, [loadSummary]);

  useEffect(() => {
    if (tab === "subscribers") void loadSubscribers();
    else void loadOrders();
    return () => listAbortRef.current?.abort();
  }, [tab, loadSubscribers, loadOrders]);

  async function saveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setSavingConfig(true);
    setError("");
    setNotice("");
    try {
      const saved = await request<VipConfig>("/vip/admin/config", {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      setDraft(saved);
      setNotice("Configuração VIP salva.");
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível salvar a configuração VIP.",
      );
    } finally {
      setSavingConfig(false);
    }
  }

  async function savePackage(
    id: string,
    patch: {
      label: string;
      durationDays: number;
      priceCents: number;
      active: boolean;
    },
  ) {
    setError("");
    setNotice("");
    try {
      await request(`/vip/admin/packages/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setNotice("Pacote atualizado.");
      await loadSummary();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível atualizar o pacote.",
      );
    }
  }

  async function handleGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!grantIdentifier.trim() || grantBusy) return;
    setGrantBusy(true);
    setError("");
    setNotice("");
    try {
      await request("/vip/admin/grant", {
        method: "POST",
        body: JSON.stringify({
          userIdentifier: grantIdentifier.trim(),
          days: grantDays,
          tier: "BASIC",
          reason: grantReason.trim() || undefined,
        }),
      });
      setGrantIdentifier("");
      setGrantReason("");
      setNotice(`Concedidos +${grantDays} dias de VIP.`);
      await Promise.all([loadSummary(), loadSubscribers()]);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível conceder VIP.",
      );
    } finally {
      setGrantBusy(false);
    }
  }

  async function handleRevoke(userId: string) {
    setError("");
    setNotice("");
    try {
      await request("/vip/admin/revoke", {
        method: "POST",
        body: JSON.stringify({ userId, reason: "Revogação manual no painel" }),
      });
      setNotice("VIP revogado e cargo Discord sincronizado.");
      await Promise.all([loadSummary(), loadSubscribers()]);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : "Não foi possível revogar o VIP.",
      );
    }
  }

  const allPackages = summary?.plans.flatMap((p) => p.packages) ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 text-snow">
      <header>
        <p className="font-mono text-xs uppercase text-ice">Administração</p>
        <h1 className="font-display text-4xl uppercase">
          VIP, Anti-Adblock & Discord
        </h1>
      </header>

      {error && (
        <p role="alert" className="border border-signal/40 p-3 text-signal">
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          aria-live="polite"
          className="border border-ice/40 bg-ice/10 p-3 text-ice"
        >
          {notice}
        </p>
      )}

      {summary && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <p className="border border-hairline bg-panel p-4 text-sm">
              LivePix:{" "}
              <strong>
                {summary.paymentAvailable ? "Configurado" : "Indisponível"}
              </strong>
            </p>
            <p className="border border-hairline bg-panel p-4 text-sm">
              Discord OAuth:{" "}
              <strong>
                {summary.discord.oauthConfigured
                  ? "Configurado"
                  : "Não configurado"}
              </strong>
            </p>
            <p className="border border-hairline bg-panel p-4 text-sm">
              Discord Bot:{" "}
              <strong>
                {summary.discord.botConfigured
                  ? "Configurado"
                  : "Não configurado"}
              </strong>
            </p>
          </div>

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["VIPs pagos ativos", summary.totals.activePaidVipUsers],
              ["Receita este mês", formatBrlCents(summary.totals.monthRevenueCents)],
              ["Receita total", formatBrlCents(summary.totals.totalRevenueCents)],
              [
                "Pedidos (pagos / pend.)",
                `${summary.totals.paidOrdersCount} / ${summary.totals.pendingOrdersCount}`,
              ],
              ["Discord vinculados", summary.discord.linkedUsers],
              ["Cargos sincronizados", summary.discord.syncedRoles],
              ["Fora do servidor", summary.discord.notInGuild],
              ["Sync pendente/falha", summary.discord.pendingOrFailed],
            ].map(([label, value]) => (
              <article
                key={String(label)}
                className="border border-hairline bg-panel p-4"
              >
                <p className="text-sm text-mist">{label}</p>
                <strong className="mt-2 block font-display text-2xl">
                  {value}
                </strong>
              </article>
            ))}
          </section>
        </>
      )}

      {draft && (
        <form
          onSubmit={(e) => void saveConfig(e)}
          className="space-y-4 border border-hairline bg-panel p-5"
        >
          <h2 className="font-display text-2xl uppercase">
            Configuração VIP & Anti-Adblock
          </h2>
          <fieldset disabled={savingConfig} className="grid gap-4 sm:grid-cols-3">
            <label>
              Modo anti-adblock
              <select
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.adblockMode}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    adblockMode: e.target.value as AdblockMode,
                  })
                }
              >
                <option value="soft">Soft wall (fechável com countdown)</option>
                <option value="hard">Hard wall (bloqueio)</option>
                <option value="off">Desligado (off)</option>
              </select>
            </label>
            <label>
              Countdown soft wall (s)
              <input
                type="number"
                min={0}
                max={60}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.adblockCountdownSeconds}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    adblockCountdownSeconds: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Soneca anti-adblock (min)
              <input
                type="number"
                min={1}
                max={1440}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.adblockSnoozeMinutes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    adblockSnoozeMinutes: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Teto máximo acumulado (dias)
              <input
                type="number"
                min={30}
                max={3650}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.maxAccumulatedDays}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    maxAccumulatedDays: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Aviso de vencimento (dias antes)
              <input
                type="number"
                min={0}
                max={30}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.expiryReminderDays}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    expiryReminderDays: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Convite do Discord (https)
              <input
                type="url"
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.discordInviteUrl}
                onChange={(e) =>
                  setDraft({ ...draft, discordInviteUrl: e.target.value })
                }
              />
            </label>
            <label>
              Bônus diário Gacha VIP (%)
              <input
                type="number"
                min={0}
                max={200}
                step={1}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.gachaDailyBonusPct ?? 25}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    gachaDailyBonusPct: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Cristais assistindo VIP (%)
              <input
                type="number"
                min={0}
                max={200}
                step={1}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.gachaWatchCrystalsPct ?? 25}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    gachaWatchCrystalsPct: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Giros extras/hora Gacha VIP
              <input
                type="number"
                min={0}
                max={10}
                step={1}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.gachaExtraSpinsPerHour ?? 1}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    gachaExtraSpinsPerHour: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Taxa mercado Gacha VIP (0–0.5, ex.: 0.05 = 5%)
              <input
                type="number"
                min={0}
                max={0.5}
                step={0.01}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.gachaMarketTaxPct ?? 0.05}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    gachaMarketTaxPct: Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Peso de voto Pedidos VIP (1–5)
              <input
                type="number"
                min={1}
                max={5}
                step={1}
                className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
                value={draft.animeRequestVoteWeight ?? 2}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    animeRequestVoteWeight: Number(e.target.value),
                  })
                }
              />
            </label>
          </fieldset>
          <button
            disabled={savingConfig}
            className="min-h-11 bg-ice px-5 font-mono text-xs font-semibold uppercase text-ink disabled:opacity-50"
          >
            {savingConfig ? "Salvando…" : "Salvar configuração"}
          </button>
        </form>
      )}

      {allPackages.length > 0 && (
        <section className="space-y-4 border border-hairline bg-panel p-5">
          <h2 className="font-display text-2xl uppercase">Pacotes VIP</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-mist">
                <tr>
                  <th className="p-3">Código</th>
                  <th className="p-3">Nome</th>
                  <th className="p-3">Dias</th>
                  <th className="p-3">Preço (centavos)</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Ação</th>
                </tr>
              </thead>
              <tbody>
                {allPackages.map((pkg) => (
                  <PackageRow key={pkg.id} pkg={pkg} onSave={savePackage} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <form
        onSubmit={(e) => void handleGrant(e)}
        className="space-y-4 border border-hairline bg-panel p-5"
      >
        <h2 className="font-display text-2xl uppercase">
          Conceder VIP manualmente
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <label>
            ID, email ou @usuário
            <input
              required
              placeholder="ex: @iarley ou email"
              className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
              value={grantIdentifier}
              onChange={(e) => setGrantIdentifier(e.target.value)}
            />
          </label>
          <label>
            Dias (1–365)
            <input
              type="number"
              min={1}
              max={365}
              required
              className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
              value={grantDays}
              onChange={(e) => setGrantDays(Number(e.target.value))}
            />
          </label>
          <label>
            Motivo (auditoria)
            <input
              placeholder="Opcional"
              className="mt-1 block min-h-11 w-full border border-mist/30 bg-ink px-3"
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
            />
          </label>
        </div>
        <button
          disabled={grantBusy}
          className="min-h-11 border border-ice px-5 font-mono text-xs uppercase text-ice hover:bg-ice/10 disabled:opacity-50"
        >
          {grantBusy ? "Concedendo…" : "Conceder VIP"}
        </button>
      </form>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("subscribers")}
            className={`min-h-11 border px-4 font-mono text-xs uppercase ${
              tab === "subscribers"
                ? "border-ice bg-ice/10 text-ice"
                : "border-hairline text-mist"
            }`}
          >
            Assinantes
          </button>
          <button
            type="button"
            onClick={() => setTab("orders")}
            className={`min-h-11 border px-4 font-mono text-xs uppercase ${
              tab === "orders"
                ? "border-ice bg-ice/10 text-ice"
                : "border-hairline text-mist"
            }`}
          >
            Pedidos PIX
          </button>
        </div>

        {tab === "subscribers" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <label>
                Filtro{" "}
                <select
                  className="min-h-11 border border-mist/30 bg-panel px-3"
                  value={subFilter}
                  onChange={(e) => {
                    setSubPage(1);
                    setSubFilter(e.target.value as typeof subFilter);
                  }}
                >
                  <option value="active">Ativos</option>
                  <option value="expired">Expirados</option>
                  <option value="all">Todos</option>
                </select>
              </label>
              <label>
                Busca{" "}
                <input
                  className="min-h-11 border border-mist/30 bg-panel px-3"
                  placeholder="Nome, usuário, email ou Discord"
                  value={subSearch}
                  onChange={(e) => {
                    setSubPage(1);
                    setSubSearch(e.target.value);
                  }}
                />
              </label>
            </div>
            {subscribers && subscribers.data.length === 0 ? (
              <p className="border border-hairline p-5 text-mist">
                Nenhum assinante encontrado.
              </p>
            ) : (
              subscribers && (
                <div className="overflow-x-auto border border-hairline">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="bg-panel text-mist">
                      <tr>
                        <th className="p-3">Usuário</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Vence em</th>
                        <th className="p-3">Discord</th>
                        <th className="p-3">Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscribers.data.map((item) => (
                        <tr key={item.id} className="border-t border-hairline">
                          <td className="p-3">
                            {item.name || item.userName || item.email}
                            <p className="text-xs text-mist">{item.email}</p>
                          </td>
                          <td className="p-3">
                            {item.isVip ? (
                              <span className="text-ice">
                                Ativo ({item.remainingVipDays}d)
                              </span>
                            ) : (
                              <span className="text-mist">Expirado</span>
                            )}
                          </td>
                          <td className="p-3">
                            {item.vipExpiresAt
                              ? new Date(item.vipExpiresAt).toLocaleDateString(
                                  "pt-BR",
                                )
                              : "—"}
                          </td>
                          <td className="p-3">
                            {item.discordUsername || "Não vinculado"}
                            <p className="text-xs text-mist">
                              {item.discordRoleSyncStatus}
                            </p>
                          </td>
                          <td className="p-3">
                            {item.isVip && (
                              <button
                                type="button"
                                onClick={() => void handleRevoke(item.id)}
                                className="min-h-11 px-2 text-signal underline"
                              >
                                Revogar VIP
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
            <div className="flex items-center gap-4">
              <button
                type="button"
                disabled={subPage <= 1}
                onClick={() => setSubPage(subPage - 1)}
                className="min-h-11 border border-hairline px-4 disabled:opacity-40"
              >
                Anterior
              </button>
              <span>
                Página {subscribers?.meta.page ?? subPage} de{" "}
                {subscribers?.meta.totalPages ?? 1}
              </span>
              <button
                type="button"
                disabled={!subscribers || subPage >= subscribers.meta.totalPages}
                onClick={() => setSubPage(subPage + 1)}
                className="min-h-11 border border-hairline px-4 disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <label>
                Status{" "}
                <select
                  className="min-h-11 border border-mist/30 bg-panel px-3"
                  value={orderStatus}
                  onChange={(e) => {
                    setOrderPage(1);
                    setOrderStatus(e.target.value as typeof orderStatus);
                  }}
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s || "Todos"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Busca{" "}
                <input
                  className="min-h-11 border border-mist/30 bg-panel px-3"
                  placeholder="Usuário, email ou ID"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderPage(1);
                    setOrderSearch(e.target.value);
                  }}
                />
              </label>
            </div>
            {orders && orders.data.length === 0 ? (
              <p className="border border-hairline p-5 text-mist">
                Nenhum pedido VIP encontrado.
              </p>
            ) : (
              orders && (
                <div className="overflow-x-auto border border-hairline">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="bg-panel text-mist">
                      <tr>
                        <th className="p-3">Usuário</th>
                        <th className="p-3">Pacote</th>
                        <th className="p-3">Valor</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Data</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.data.map((order) => (
                        <tr key={order.id} className="border-t border-hairline">
                          <td className="p-3">
                            {order.user.name ||
                              order.user.userName ||
                              order.user.email}
                          </td>
                          <td className="p-3">
                            {order.package.label} (+{order.durationDays}d)
                          </td>
                          <td className="p-3">
                            {formatBrlCents(order.amountCents)}
                          </td>
                          <td className="p-3">{order.status}</td>
                          <td className="p-3">
                            {new Date(
                              order.confirmedAt || order.createdAt,
                            ).toLocaleString("pt-BR")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
            <div className="flex items-center gap-4">
              <button
                type="button"
                disabled={orderPage <= 1}
                onClick={() => setOrderPage(orderPage - 1)}
                className="min-h-11 border border-hairline px-4 disabled:opacity-40"
              >
                Anterior
              </button>
              <span>
                Página {orders?.meta.page ?? orderPage} de{" "}
                {orders?.meta.totalPages ?? 1}
              </span>
              <button
                type="button"
                disabled={!orders || orderPage >= orders.meta.totalPages}
                onClick={() => setOrderPage(orderPage + 1)}
                className="min-h-11 border border-hairline px-4 disabled:opacity-40"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
