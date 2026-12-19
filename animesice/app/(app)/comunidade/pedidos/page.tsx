"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import { Avatar } from "@/components/common/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageTitle } from "@/components/ui/PageTitle";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { UserProfilePreview } from "@/features/social/identity";
import { VipBadge } from "@/features/vip/VipBadge";
import { vipFrameClass, vipNameClass } from "@/features/vip/cosmetics";
import { useVipStatus } from "@/features/vip/useVipStatus";
import type { AnimeRequestItem, Paginated } from "@/types";

const PAGE_SIZE = 20;

const STATUS_LABELS: Record<string, string> = {
  ALL: "Todos",
  OPEN: "Em aberto",
  ACKNOWLEDGED: "Reconhecido",
  RESOLVED: "Resolvido",
  COMPLETED: "Concluído",
  WONT_FIX: "Não será corrigido",
  REJECTED: "Rejeitado",
};

const STATUS_BADGE: Record<string, string> = {
  OPEN: "badge-ice",
  ACKNOWLEDGED: "badge-ice",
  RESOLVED: "badge-ice",
  COMPLETED: "badge-ice",
  WONT_FIX: "badge-muted",
  REJECTED: "badge-signal",
};

export default function PedidosPage() {
  const { user } = useAuth();
  const { isVip } = useVipStatus();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [items, setItems] = useState<AnimeRequestItem[]>([]);
  const [meta, setMeta] = useState<Paginated<AnimeRequestItem>["meta"] | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [votingId, setVotingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setListLoading(true);
    setListError("");
    try {
      const res = await api.listAnimeRequests(
        page,
        PAGE_SIZE,
        statusFilter === "ALL" ? undefined : statusFilter,
      );
      setItems(res.data);
      setMeta(res.meta);
    } catch (err) {
      setListError(
        err instanceof ApiError ? err.message : "Erro ao carregar pedidos.",
      );
    } finally {
      setListLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await api.createAnimeRequest({ title: title.trim(), notes: notes.trim() || undefined });
      setSuccess("Pedido criado com sucesso! Outros usuários podem votar agora.");
      setTitle("");
      setNotes("");
      if (statusFilter !== "ALL" && statusFilter !== "OPEN") {
        setStatusFilter("ALL");
        setPage(1);
      } else if (page !== 1) {
        setPage(1);
      } else {
        await loadRequests();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao criar pedido.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVote(id: string) {
    if (!user || votingId === id) return;
    setVotingId(id);
    setListError("");
    try {
      const res = await api.voteAnimeRequest(id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, hasVoted: res.voted, voteCount: res.voteCount }
            : item,
        ),
      );
    } catch (err) {
      setListError(
        err instanceof ApiError ? err.message : "Erro ao registrar voto.",
      );
    } finally {
      setVotingId(null);
    }
  }

  const totalPages = meta?.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <PageTitle text="Pedidos de anime" badge="peça e vote" />

      {user ? (
        <form onSubmit={handleSubmit} className="mb-8 max-w-lg space-y-3 border border-hairline bg-panel p-4">
          <div>
            <label htmlFor="pedido-titulo" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
              Título do anime
            </label>
            <input
              id="pedido-titulo"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              required
              className="field"
              placeholder="Ex: Frieren: Beyond Journey's End"
            />
          </div>
          <div>
            <label htmlFor="pedido-notas" className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
              Notas (opcional)
            </label>
            <textarea
              id="pedido-notas"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              rows={3}
              className="field"
              placeholder="Link MAL, AniList, ou detalhes..."
            />
          </div>
          {isVip && (
            <p className="rounded border border-ice/30 bg-ice/10 px-3 py-2 font-mono text-caption text-ice">
              VIP ativo: seu voto vale 2x e novos pedidos recebem destaque VIP.
            </p>
          )}
          {error && <p className="text-body-sm text-signal">{error}</p>}
          {success && <p className="text-body-sm text-ice">{success}</p>}
          <button
            type="submit"
            disabled={loading}
            className="btn-ghost min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice"
          >
            {loading ? "Enviando..." : "Criar pedido"}
          </button>
        </form>
      ) : (
        <p className="mb-8 text-body-sm text-mist">
          <Link href="/login" className="text-ice underline">Entre</Link> para criar e votar em pedidos.
        </p>
      )}

      <section aria-labelledby="pedidos-lista-titulo">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="pedidos-lista-titulo" className="shelf-label mb-0">
            Pedidos da comunidade{" "}
            {meta && <span className="shelf-label-data">{meta.total}</span>}
          </h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar pedidos por status">
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setStatusFilter(key);
                  setPage(1);
                }}
                aria-pressed={statusFilter === key}
                className={`min-h-11 border px-3 py-1.5 font-mono text-caption uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                  statusFilter === key
                    ? "border-ice/50 bg-ice/15 text-ice"
                    : "border-hairline bg-panel text-mist hover:border-ice/40 hover:text-snow"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {listError && (
          <p role="alert" className="mb-4 text-body-sm text-signal">
            {listError}
          </p>
        )}

        {listLoading ? (
          <div className="flex items-center justify-center py-10" aria-busy="true">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-ice border-t-transparent" />
            <span className="ml-2 text-body-sm text-mist">Carregando pedidos...</span>
          </div>
        ) : items.length === 0 ? (
          <EmptyState text="Nenhum pedido encontrado." variant="compact" />
        ) : (
          <div className="space-y-3">
            {items.map((req) => {
              const reqNameStyle = req.user?.isVip
                ? vipNameClass(req.user.vipNameStyle, true)
                : "";
              const reqFrameClass = req.user?.isVip
                ? vipFrameClass(req.user.vipAvatarFrame, true)
                : "";
              return (
                <article
                  key={req.id}
                  className={`border bg-panel p-4 transition-colors ${
                    req.isVipPriority ? "border-ice/40" : "border-hairline"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <button
                      type="button"
                      onClick={() => handleVote(req.id)}
                      disabled={!user || votingId === req.id}
                      aria-pressed={req.hasVoted}
                      aria-label={
                        req.hasVoted
                          ? `Remover voto de ${req.title}`
                          : `Votar em ${req.title}`
                      }
                      title={
                        user
                          ? req.hasVoted
                            ? "Remover voto"
                            : "Votar neste pedido"
                          : "Entre para votar"
                      }
                      className={`inline-flex min-h-11 min-w-12 shrink-0 flex-col items-center justify-center border px-2.5 py-1.5 font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice ${
                        req.hasVoted
                          ? "border-ice/50 bg-ice/15 text-ice"
                          : "border-hairline bg-slate/40 text-mist hover:border-ice/40 hover:text-snow"
                      } ${!user ? "cursor-default opacity-70" : "cursor-pointer"}`}
                    >
                      <span aria-hidden="true" className="text-caption leading-none">
                        ▲
                      </span>
                      <span className="mt-1 text-body-sm font-semibold tabular-nums leading-none">
                        {req.voteCount}
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {req.isVipPriority && (
                          <span className="inline-flex items-center rounded-full border border-ice/50 bg-ice/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ice">
                            Pedido VIP
                          </span>
                        )}
                        <span className={`badge ${STATUS_BADGE[req.status] ?? "badge-muted"}`}>
                          {STATUS_LABELS[req.status] ?? req.status}
                        </span>
                        <span className="font-mono text-caption text-mist-soft">
                          {new Date(req.createdAt).toLocaleDateString("pt-BR")}
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-body-md font-semibold text-snow">
                        {req.title}
                      </h3>
                      {req.alternativeTitle && (
                        <p className="text-caption text-mist">
                          Alt: {req.alternativeTitle}
                        </p>
                      )}
                      {req.notes && (
                        <p className="mt-1 whitespace-pre-line text-body-sm text-mist">
                          {req.notes}
                        </p>
                      )}
                      {req.adminNote && (
                        <div className="mt-2 border-l-2 border-ice/30 pl-3 text-body-sm text-mist">
                          <span className="font-mono text-caption uppercase tracking-wider text-ice/60">
                            Resposta:{" "}
                          </span>
                          {req.adminNote}
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-caption text-mist">
                        <span>Por</span>
                        {req.user ? (
                          <UserProfilePreview
                            user={req.user}
                            className="inline-flex items-center gap-1.5"
                          >
                            <Avatar
                              name={req.user.userName || req.user.name}
                              src={req.user.avatar}
                              size={20}
                              className={reqFrameClass}
                            />
                            <span className={`font-medium ${reqNameStyle || "text-snow"}`}>
                              {req.user.userName || req.user.name || "Anônimo"}
                            </span>
                          </UserProfilePreview>
                        ) : (
                          <span className="font-medium text-snow">Anônimo</span>
                        )}
                        {req.user?.isVip && (
                          <VipBadge
                            size="sm"
                            tier={req.user.vipTier}
                            months={req.user.vipMonths}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <PaginationControls
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          label="Paginação de pedidos"
        />
      </section>
    </div>
  );
}
