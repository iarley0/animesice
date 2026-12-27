"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, request } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { isPrivileged } from "@/lib/role";
import { AffiliateCard } from "@/features/affiliates/AffiliateCard";
import {
  AFFILIATE_PLACEMENT_LABELS,
  AFFILIATE_PROVIDER_LABELS,
  type AffiliateAdminListResponse,
  type AffiliateAnimeSummary,
  type AffiliateOfferAdmin,
  type AffiliatePlacement,
  type AffiliateProvider,
  type AffiliateStatsResponse,
  type CreateAffiliateOfferPayload,
} from "@/types/affiliates";

interface FormState {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  provider: AffiliateProvider;
  placement: AffiliatePlacement;
  ctaLabel: string;
  priority: string;
  active: boolean;
  anime: AffiliateAnimeSummary | null;
}

const EMPTY_FORM: FormState = {
  title: "",
  description: "",
  url: "",
  imageUrl: "",
  provider: "AMAZON",
  placement: "ANIME_DETAIL",
  ctaLabel: "",
  priority: "0",
  active: true,
  anime: null,
};

function isHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function AdminAfiliadosPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<AffiliateOfferAdmin[]>([]);
  const [stats, setStats] = useState<AffiliateStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("");
  const [placementFilter, setPlacementFilter] = useState<string>("");
  const [activeFilter, setActiveFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [animeQuery, setAnimeQuery] = useState("");
  const [animeResults, setAnimeResults] = useState<AffiliateAnimeSummary[]>([]);
  const [searchingAnime, setSearchingAnime] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AffiliateOfferAdmin | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async () => {
    if (!isPrivileged(user)) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");
      if (search) params.set("search", search);
      if (providerFilter) params.set("provider", providerFilter);
      if (placementFilter) params.set("placement", placementFilter);
      if (activeFilter === "true" || activeFilter === "false") {
        params.set("active", activeFilter);
      }

      const [listRes, statsRes] = await Promise.all([
        request<AffiliateAdminListResponse>(`/affiliates/admin?${params.toString()}`),
        request<AffiliateStatsResponse>("/affiliates/admin/stats"),
      ]);
      setItems(listRes.data);
      setTotalPages(Math.max(1, listRes.meta.totalPages));
      setStats(statsRes);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Não foi possível carregar as ofertas de afiliados.",
      );
    } finally {
      setLoading(false);
    }
  }, [user, page, search, providerFilter, placementFilter, activeFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Anime lookup inside form
  useEffect(() => {
    const q = animeQuery.trim();
    if (!formOpen || q.length < 2) {
      setAnimeResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearchingAnime(true);
      request<{ data?: AffiliateAnimeSummary[] } | AffiliateAnimeSummary[]>(
        `/animes?search=${encodeURIComponent(q)}&limit=6`,
      )
        .then((res) => {
          const list = Array.isArray(res) ? res : res?.data ?? [];
          setAnimeResults(
            list.map((a) => ({
              id: a.id,
              slug: a.slug,
              title: a.title,
              coverImage: a.coverImage ?? null,
            })),
          );
        })
        .catch(() => setAnimeResults([]))
        .finally(() => setSearchingAnime(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [animeQuery, formOpen]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setAnimeQuery("");
    setAnimeResults([]);
    setFormOpen(true);
  };

  const openEdit = (offer: AffiliateOfferAdmin) => {
    setEditingId(offer.id);
    setForm({
      title: offer.title,
      description: offer.description ?? "",
      url: offer.url,
      imageUrl: offer.imageUrl ?? "",
      provider: offer.provider,
      placement: offer.placement,
      ctaLabel: offer.ctaLabel ?? "",
      priority: String(offer.priority ?? 0),
      active: offer.active,
      anime: offer.anime,
    });
    setFormError(null);
    setAnimeQuery("");
    setAnimeResults([]);
    setFormOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    const title = form.title.trim();
    const url = form.url.trim();
    const imageUrl = form.imageUrl.trim();
    if (title.length < 2) {
      setFormError("Informe um título com pelo menos 2 caracteres.");
      return;
    }
    if (!isHttpsUrl(url)) {
      setFormError("A URL da oferta deve começar com https://");
      return;
    }
    if (imageUrl && !isHttpsUrl(imageUrl)) {
      setFormError("A URL da imagem deve começar com https://");
      return;
    }
    const parsedPriority = Number.parseInt(form.priority, 10);
    const priority = Number.isFinite(parsedPriority)
      ? Math.min(1000, Math.max(-100, parsedPriority))
      : 0;

    const payload: CreateAffiliateOfferPayload = {
      title,
      description: form.description.trim() || null,
      url,
      imageUrl: imageUrl || null,
      provider: form.provider,
      placement: form.placement,
      ctaLabel: form.ctaLabel.trim() || null,
      animeId: form.anime?.id ?? null,
      active: form.active,
      priority,
    };

    setSaving(true);
    try {
      if (editingId) {
        await request(`/affiliates/admin/${encodeURIComponent(editingId)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await request("/affiliates/admin", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setFormOpen(false);
      await loadData();
    } catch (e) {
      setFormError(
        e instanceof ApiError ? e.message : "Erro ao salvar oferta de afiliado.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (offer: AffiliateOfferAdmin) => {
    const nextActive = !offer.active;
    setTogglingId(offer.id);
    setItems((prev) =>
      prev.map((item) =>
        item.id === offer.id ? { ...item, active: nextActive } : item,
      ),
    );
    try {
      await request(`/affiliates/admin/${encodeURIComponent(offer.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ active: nextActive }),
      });
      await loadData();
    } catch (e) {
      // Rollback optimistic toggle
      setItems((prev) =>
        prev.map((item) =>
          item.id === offer.id ? { ...item, active: offer.active } : item,
        ),
      );
      setError(
        e instanceof ApiError
          ? e.message
          : "Não foi possível atualizar o status da oferta.",
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await request(`/affiliates/admin/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await loadData();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Não foi possível excluir a oferta.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const previewOffer = useMemo(
    () => ({
      id: editingId ?? "preview",
      title: form.title.trim() || "Título da oferta de afiliado",
      description:
        form.description.trim() ||
        "Descrição curta da recomendação exibida no catálogo ou leitor.",
      url: isHttpsUrl(form.url.trim()) ? form.url.trim() : "https://example.com",
      imageUrl: isHttpsUrl(form.imageUrl.trim()) ? form.imageUrl.trim() : null,
      provider: form.provider,
      placement: form.placement,
      ctaLabel: form.ctaLabel.trim() || null,
      animeId: form.anime?.id ?? null,
    }),
    [editingId, form],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-display-xl text-snow">Afiliados</h1>
          <p className="mt-1 text-body-sm text-mist">
            Gerencie recomendações de parceiros exibidas nas páginas de anime e no leitor de mangá.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="btn-ice min-h-11 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          Nova oferta
        </button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border border-hairline bg-panel/60 p-4">
          <p className="font-mono text-caption uppercase tracking-wider text-mist">Total</p>
          <p className="mt-1 font-display text-display-md text-snow tabular-nums">
            {stats?.total ?? "—"}
          </p>
        </div>
        <div className="border border-hairline bg-panel/60 p-4">
          <p className="font-mono text-caption uppercase tracking-wider text-mist">Ativas</p>
          <p className="mt-1 font-display text-display-md text-ice tabular-nums">
            {stats?.active ?? "—"}
          </p>
        </div>
        <div className="border border-hairline bg-panel/60 p-4">
          <p className="font-mono text-caption uppercase tracking-wider text-mist">Inativas</p>
          <p className="mt-1 font-display text-display-md text-mist tabular-nums">
            {stats?.inactive ?? "—"}
          </p>
        </div>
        <div className="border border-hairline bg-panel/60 p-4">
          <p className="font-mono text-caption uppercase tracking-wider text-mist">Cliques</p>
          <p className="mt-1 font-display text-display-md text-snow tabular-nums">
            {stats?.totalClicks ?? "—"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 border border-hairline bg-panel/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Buscar oferta ou anime..."
          aria-label="Buscar oferta ou anime"
          className="field"
        />
        <select
          value={providerFilter}
          onChange={(e) => {
            setProviderFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filtrar por parceiro"
          className="field cursor-pointer"
        >
          <option value="">Todos os parceiros</option>
          {(Object.keys(AFFILIATE_PROVIDER_LABELS) as AffiliateProvider[]).map((p) => (
            <option key={p} value={p}>
              {AFFILIATE_PROVIDER_LABELS[p]}
            </option>
          ))}
        </select>
        <select
          value={placementFilter}
          onChange={(e) => {
            setPlacementFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filtrar por posicionamento"
          className="field cursor-pointer"
        >
          <option value="">Todos os locais</option>
          {(Object.keys(AFFILIATE_PLACEMENT_LABELS) as AffiliatePlacement[]).map((p) => (
            <option key={p} value={p}>
              {AFFILIATE_PLACEMENT_LABELS[p]}
            </option>
          ))}
        </select>
        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filtrar por status"
          className="field cursor-pointer"
        >
          <option value="">Todos os status</option>
          <option value="true">Ativas</option>
          <option value="false">Inativas</option>
        </select>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border border-signal/40 bg-signal/10 p-4 text-body-sm text-signal"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="btn-ghost min-h-9 cursor-pointer border-signal/40 text-signal"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Loading / empty / list */}
      {loading ? (
        <p className="text-body-sm text-mist">Carregando ofertas de afiliados...</p>
      ) : items.length === 0 ? (
        <div className="border border-hairline bg-panel/30 p-8 text-center">
          <p className="text-body-sm text-mist">Nenhuma oferta encontrada com os filtros atuais.</p>
          <button
            type="button"
            onClick={openCreate}
            className="btn-ice mt-4 min-h-11 cursor-pointer"
          >
            Criar primeira oferta
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((offer) => (
            <div
              key={offer.id}
              className="flex flex-col gap-4 border border-hairline bg-panel/60 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-ice/40 bg-ice/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ice">
                    {AFFILIATE_PROVIDER_LABELS[offer.provider]}
                  </span>
                  <span className="font-mono text-[11px] text-mist">
                    {AFFILIATE_PLACEMENT_LABELS[offer.placement]}
                  </span>
                  <span className="font-mono text-[11px] text-mist tabular-nums">
                    · {offer.clickCount} cliques
                  </span>
                </div>
                <h2 className="mt-1 truncate font-display text-display-sm text-snow">
                  {offer.title}
                </h2>
                <p className="mt-0.5 text-caption text-mist">
                  {offer.anime ? `Anime: ${offer.anime.title}` : "Fallback global"} · Prioridade {offer.priority}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={offer.active}
                  aria-label={offer.active ? `Desativar ${offer.title}` : `Ativar ${offer.title}`}
                  disabled={togglingId === offer.id}
                  onClick={() => void handleToggleActive(offer)}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 border px-3 text-caption font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed disabled:opacity-60 ${
                    offer.active
                      ? "border-ice/50 bg-ice/15 text-ice"
                      : "border-hairline bg-ink text-mist"
                  }`}
                >
                  {offer.active ? "Ativa" : "Inativa"}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(offer)}
                  aria-label={`Editar ${offer.title}`}
                  className="btn-ghost min-h-10 cursor-pointer px-3 text-caption"
                >
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(offer)}
                  aria-label={`Excluir ${offer.title}`}
                  className="btn-ghost min-h-10 cursor-pointer border-signal/30 px-3 text-caption text-signal hover:border-signal"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-ghost min-h-10 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                Anterior
              </button>
              <span className="font-mono text-caption text-mist tabular-nums">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-ghost min-h-10 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                Próxima
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create/Edit drawer modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Editar oferta de afiliado" : "Nova oferta de afiliado"}
        >
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto border border-hairline bg-ink p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-display-md text-snow">
                {editingId ? "Editar oferta" : "Nova oferta"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Fechar formulário"
                className="btn-ghost min-h-10 cursor-pointer px-3"
              >
                Fechar
              </button>
            </div>

            {formError && (
              <div role="alert" className="border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="aff-title" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Título
                </label>
                <input
                  id="aff-title"
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="field"
                  placeholder="Ex.: Mangá Frieren Vol. 1"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="aff-desc" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Descrição (opcional)
                </label>
                <textarea
                  id="aff-desc"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="field"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="aff-url" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  URL de afiliado (HTTPS)
                </label>
                <input
                  id="aff-url"
                  type="url"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  className="field"
                  placeholder="https://www.amazon.com.br/..."
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="aff-image" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  URL da imagem (HTTPS, opcional)
                </label>
                <input
                  id="aff-image"
                  type="url"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="field"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label htmlFor="aff-provider" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Parceiro
                </label>
                <select
                  id="aff-provider"
                  value={form.provider}
                  onChange={(e) =>
                    setForm({ ...form, provider: e.target.value as AffiliateProvider })
                  }
                  className="field cursor-pointer"
                >
                  {(Object.keys(AFFILIATE_PROVIDER_LABELS) as AffiliateProvider[]).map((p) => (
                    <option key={p} value={p}>
                      {AFFILIATE_PROVIDER_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="aff-placement" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Local de exibição
                </label>
                <select
                  id="aff-placement"
                  value={form.placement}
                  onChange={(e) =>
                    setForm({ ...form, placement: e.target.value as AffiliatePlacement })
                  }
                  className="field cursor-pointer"
                >
                  {(Object.keys(AFFILIATE_PLACEMENT_LABELS) as AffiliatePlacement[]).map((p) => (
                    <option key={p} value={p}>
                      {AFFILIATE_PLACEMENT_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="aff-cta" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Texto do botão (opcional)
                </label>
                <input
                  id="aff-cta"
                  type="text"
                  value={form.ctaLabel}
                  onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                  className="field"
                  placeholder="Padrão do parceiro"
                />
              </div>

              <div>
                <label htmlFor="aff-priority" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Prioridade (-100 a 1000)
                </label>
                <input
                  id="aff-priority"
                  type="number"
                  min={-100}
                  max={1000}
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="field"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="aff-anime" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
                  Vincular anime (opcional — vazio = fallback global)
                </label>
                {form.anime ? (
                  <div className="flex items-center justify-between gap-2 border border-ice/40 bg-ice/10 px-3 py-2">
                    <span className="text-body-sm text-snow">{form.anime.title}</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, anime: null })}
                      className="cursor-pointer font-mono text-caption text-ice hover:underline"
                    >
                      Limpar (global)
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      id="aff-anime"
                      type="search"
                      value={animeQuery}
                      onChange={(e) => setAnimeQuery(e.target.value)}
                      placeholder="Buscar anime pelo nome..."
                      className="field"
                    />
                    {searchingAnime && (
                      <p className="text-caption text-mist">Buscando animes...</p>
                    )}
                    {animeResults.length > 0 && (
                      <ul className="max-h-40 overflow-y-auto border border-hairline bg-panel">
                        {animeResults.map((anime) => (
                          <li key={anime.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setForm({ ...form, anime });
                                setAnimeQuery("");
                                setAnimeResults([]);
                              }}
                              className="w-full cursor-pointer px-3 py-2 text-left text-body-sm text-snow hover:bg-ice/15"
                            >
                              {anime.title}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    className="h-4 w-4 accent-ice"
                  />
                  <span className="text-body-sm text-snow">Oferta ativa</span>
                </label>
              </div>
            </div>

            <div className="border-t border-hairline pt-4">
              <p className="mb-2 font-mono text-caption uppercase tracking-wider text-mist">
                Pré-visualização ao vivo (tracking desativado)
              </p>
              <AffiliateCard offer={previewOffer} preview />
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-hairline pt-4">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="btn-ghost min-h-11 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="btn-ice min-h-11 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Criar oferta"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão"
        >
          <div className="w-full max-w-md border border-signal/40 bg-ink p-5 space-y-4">
            <h2 className="font-display text-display-sm text-snow">Excluir oferta?</h2>
            <p className="text-body-sm text-mist">
              Tem certeza que deseja excluir <strong className="text-snow">{deleteTarget.title}</strong>? Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-ghost min-h-10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="btn-ghost min-h-10 cursor-pointer border-signal/50 bg-signal/15 text-signal disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
