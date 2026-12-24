"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AdaptiveImage } from "@/components/common/AdaptiveImage";
import { UserProfilePreview } from "@/features/social/components/UserProfilePreview";
import Link from "@/runtime/link";
import { api, ApiError } from "@/lib/api";
import type { CommunityListDetail } from "@/types";
import { PageTitle } from "@/components/ui/PageTitle";
import { Avatar } from "@/components/common/Avatar";
import { displayName } from "@/lib/displayName";
import { useAuth } from "@/lib/auth-context";
import { ListMosaic } from "./ListMosaic";
import { formatPtCount, moveItemId, resolveToggleCount } from "./logic";

type SortMode = "manual" | "rating" | "recent";

const BTN_FOCUS =
  "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice disabled:cursor-not-allowed motion-reduce:transform-none motion-reduce:transition-none";

export function CommunityListDetailView({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [list, setList] = useState<CommunityListDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<SortMode>("manual");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "TV" | "MOVIE">("ALL");
  const [notice, notify] = useState("");
  const [pending, setPending] = useState("");
  const [reordering, setReordering] = useState(false);
  const [copied, setCopied] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const focusHandleIdRef = useRef<string | null>(null);
  const busy = !!pending;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const id = focusHandleIdRef.current;
    if (!id || !reordering) return;
    const target = document.querySelector<HTMLButtonElement>(
      `[data-reorder-handle="${id}"]`,
    );
    if (target) {
      target.focus();
      focusHandleIdRef.current = null;
    }
  }, [list, reordering]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getCommunityList(slug)
      .then((data) => {
        if (!cancelled) {
          setList(data);
        }
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof ApiError ? err.message : "Lista não encontrada.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const items = useMemo(() => {
    if (!list) return [];
    let arr = [...list.items];
    if (typeFilter !== "ALL")
      arr = arr.filter((i) =>
        typeFilter === "MOVIE"
          ? i.anime.format === "MOVIE"
          : i.anime.format !== "MOVIE",
      );
    if (sort === "rating")
      arr.sort((a, b) => (b.anime.rating ?? -1) - (a.anime.rating ?? -1));
    if (sort === "recent")
      arr.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    if (sort === "manual") arr.sort((a, b) => a.order - b.order);
    return arr;
  }, [list, sort, typeFilter]);

  async function toggleLike() {
    if (!list || !user || busy) return;
    notify("");
    setPending("like");
    try {
      const res = await api.toggleCommunityListLike(list.slug);
      setList({
        ...list,
        liked: res.liked,
        _count: {
          ...list._count,
          likes: resolveToggleCount(list._count.likes, res.liked, res.likesCount),
        },
      });
      notify(res.liked ? "Lista curtida." : "Curtida removida.");
    } catch {
      notify("Falha ao atualizar Lista.");
    } finally {
      setPending("");
    }
  }
  async function toggleSave() {
    if (!list || !user || busy) return;
    notify("");
    setPending("save");
    try {
      const res = await api.toggleCommunityListSave(list.slug);
      setList({
        ...list,
        saved: res.saved,
        _count: {
          ...list._count,
          saves: resolveToggleCount(list._count.saves, res.saved, res.savesCount),
        },
      });
      notify(res.saved ? "Lista salva." : "Lista removida dos salvos.");
    } catch {
      notify("Falha ao atualizar Lista.");
    } finally {
      setPending("");
    }
  }
  function handleShare() {
    const url = window.location.href;
    if (!navigator.clipboard?.writeText) {
      notify("Copie o endereço desta página.");
      return;
    }
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true);
        notify("Link da Lista copiado.");
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopied(false);
          copyTimerRef.current = null;
        }, 2500);
      })
      .catch(() => {
        setCopied(false);
        notify("Copie o endereço desta página.");
      });
  }
  async function updateItem(
    action: string,
    request: Promise<CommunityListDetail>,
    successMessage = "Lista atualizada.",
  ) {
    setPending(action);
    notify("");
    try {
      setList(await request);
      notify(successMessage);
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : "Falha ao atualizar a Lista.",
      );
    } finally {
      setPending("");
    }
  }
  function moveItem(
    fromIndex: number,
    toIndex: number,
    actionKey: string,
    restoreFocus = false,
  ) {
    if (!list || busy) return;
    const targetItem = items[fromIndex];
    if (!targetItem || fromIndex === toIndex) return;
    if (toIndex < 0 || toIndex >= items.length) return;
    const ids = moveItemId(
      items.map((i) => i.id),
      fromIndex,
      toIndex,
    );
    if (restoreFocus) {
      focusHandleIdRef.current = targetItem.id;
    }
    void updateItem(
      actionKey,
      api.reorderCommunityListItems(slug, ids),
      `${targetItem.anime.title} movido para a posição ${toIndex + 1} de ${items.length}.`,
    );
  }

  if (loading)
    return (
      <div className="mx-auto max-w-shelf px-4 py-6 text-body-sm text-mist">
        Carregando lista...
      </div>
    );
  if (error || !list)
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">
          {error || "Lista não encontrada."}
        </p>
      </div>
    );

  const canReorder =
    list.canEdit && sort === "manual" && typeFilter === "ALL" && items.length > 1;
  const isReordering = canReorder && reordering;

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <div className="mb-6 grid gap-5 rounded border border-hairline bg-panel p-4 md:grid-cols-[220px_minmax(0,1fr)] [overflow-wrap:anywhere]">
        <ListMosaic list={list} layout="grid" priority />
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="border border-hairline px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mist">
              {list.isPublic ? "Pública" : "Privada"}
            </span>
            {list.tags.map((t) => (
              <Link
                key={t}
                href={`/comunidade/listas?tag=${encodeURIComponent(t)}`}
                className="inline-flex min-h-8 items-center border border-hairline px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mist transition-colors hover:border-ice/60 hover:text-ice"
              >
                #{t}
              </Link>
            ))}
          </div>
          <PageTitle text={list.title} badge="lista" />
          {list.description ? (
            <p className="mb-3 max-w-2xl text-body-sm text-mist">
              {list.description}
            </p>
          ) : null}
          <div className="mb-4 flex flex-wrap items-center gap-3 text-body-sm text-mist">
            <UserProfilePreview
              user={list.owner}
              className="inline-flex items-center gap-2 hover:text-ice"
            >
              <Avatar
                name={displayName(list.owner)}
                src={list.owner.avatar}
                size={24}
              />
              {displayName(list.owner)}
            </UserProfilePreview>
            <span>{formatPtCount(list._count.items, "título", "títulos")}</span>
            <span>{list.views} views</span>
            <span>
              Atualizada em{" "}
              {new Date(list.updatedAt).toLocaleDateString("pt-BR")}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:px-2 sm:[&>*]:px-4">
            <button
              className={`btn-ghost ${BTN_FOCUS}`}
              type="button"
              aria-pressed={list.liked}
              aria-busy={pending === "like"}
              onClick={toggleLike}
              disabled={!user || busy}
            >
              {pending === "like"
                ? "Aguarde…"
                : list.liked
                  ? "Curtida"
                  : "Curtir"}{" "}
              ({list._count.likes})
            </button>
            <button
              className={`btn-ghost ${BTN_FOCUS}`}
              type="button"
              aria-pressed={list.saved}
              aria-busy={pending === "save"}
              onClick={toggleSave}
              disabled={!user || busy}
            >
              {pending === "save"
                ? "Salvando…"
                : list.saved
                  ? "Salva"
                  : "Salvar"}{" "}
              ({list._count.saves})
            </button>
            <button
              className={`btn-ghost ${BTN_FOCUS}`}
              type="button"
              aria-pressed={copied}
              onClick={handleShare}
            >
              {copied ? "Link copiado ✓" : "Compartilhar"}
            </button>
            {list.ownerId === user?.id && (
              <Link
                href={`/comunidade/listas/${list.slug}/editar`}
                className={`btn-ice ${BTN_FOCUS}`}
              >
                Editar
              </Link>
            )}
          </div>
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mt-2 text-body-sm text-ice empty:hidden"
          >
            {notice}
          </p>
          {!user && (
            <p className="mt-2 text-caption text-mist">
              Entre para curtir ou salvar esta lista.
            </p>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="basis-full font-mono text-caption uppercase tracking-wider text-mist sm:basis-auto">
          Ordenar
        </span>
        {(
          [
            ["manual", "Manual"],
            ["rating", "Nota"],
            ["recent", "Adicionados"],
          ] as const
        ).map(([v, l]) => (
          <button
            type="button"
            key={v}
            onClick={() => {
              setSort(v);
              if (v !== "manual") setReordering(false);
            }}
            aria-pressed={sort === v}
            className={`btn-filter flex-1 px-2 sm:flex-none sm:px-3 ${BTN_FOCUS}`}
          >
            {l}
          </button>
        ))}
        <span className="basis-full font-mono text-caption uppercase tracking-wider text-mist sm:ml-2 sm:basis-auto">
          Tipo
        </span>
        {(
          [
            ["ALL", "Todos"],
            ["TV", "Anime"],
            ["MOVIE", "Filme"],
          ] as const
        ).map(([v, l]) => (
          <button
            type="button"
            key={v}
            onClick={() => {
              setTypeFilter(v);
              if (v !== "ALL") setReordering(false);
            }}
            aria-pressed={typeFilter === v}
            className={`btn-filter flex-1 px-2 sm:flex-none sm:px-3 ${BTN_FOCUS}`}
          >
            {l}
          </button>
        ))}
        {canReorder && (
          <button
            type="button"
            onClick={() => setReordering((r) => !r)}
            aria-pressed={reordering}
            className={`btn-filter sm:ml-auto ${BTN_FOCUS}`}
          >
            {reordering ? "Concluir ordenação" : "Reordenar"}
          </button>
        )}
      </div>

      {isReordering && (
        <p className="mb-3 rounded border border-ice/35 bg-ice/10 px-3 py-2 text-body-sm text-snow">
          Modo de reordenação ativo: arraste um item ou use as setas ↑/↓ (e
          Home/End) no botão de mover, ou clique em Subir/Descer.
        </p>
      )}

      {items.length === 0 ? (
        <div className="border border-hairline bg-panel p-8 text-center">
          <p className="font-display text-xl text-snow">
            {list.items.length > 0
              ? "Nenhum título corresponde ao filtro selecionado."
              : "Lista vazia por enquanto."}
          </p>
          <p className="mt-2 text-body-sm text-mist">
            {list.items.length > 0
              ? "Altere o filtro de tipo para ver os demais títulos desta lista."
              : "Use “Adicionar à lista” nos animes para começar esta curadoria."}
          </p>
          {list.items.length > 0 ? (
            <button
              type="button"
              onClick={() => setTypeFilter("ALL")}
              className="btn-ghost mt-4 inline-flex"
            >
              Mostrar todos
            </button>
          ) : (
            <Link href="/animes" className="btn-ghost mt-4 inline-flex">
              Explorar animes
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={item.id}
              draggable={isReordering && !busy}
              onDragStart={(e) => {
                if (!isReordering || busy) return;
                setDraggedId(item.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", item.id);
              }}
              onDragOver={(e) => {
                if (!isReordering || busy || !draggedId || draggedId === item.id)
                  return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                setDragOverId(item.id);
              }}
              onDragLeave={() => {
                if (dragOverId === item.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                if (!isReordering || busy) return;
                e.preventDefault();
                const sourceId =
                  draggedId || e.dataTransfer.getData("text/plain");
                const fromIndex = items.findIndex((i) => i.id === sourceId);
                setDraggedId(null);
                setDragOverId(null);
                if (fromIndex !== -1 && fromIndex !== idx) {
                  moveItem(fromIndex, idx, `move-${sourceId}`);
                }
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`flex flex-wrap items-start gap-3 rounded border bg-panel p-3 transition-colors motion-reduce:transition-none [overflow-wrap:anywhere] ${
                dragOverId === item.id
                  ? "border-ice bg-ice/10"
                  : draggedId === item.id
                    ? "border-ice/50 opacity-70"
                    : "border-hairline"
              }`}
            >
              <div className="flex shrink-0 flex-col items-center gap-1">
                <div className="w-5 text-center font-mono text-caption text-mist">
                  {idx + 1}
                </div>
                {isReordering && (
                  <button
                    type="button"
                    data-reorder-handle={item.id}
                    disabled={busy}
                    aria-label={`Mover ${item.anime.title}, posição ${idx + 1} de ${items.length}. Use seta para cima ou para baixo.`}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" && idx > 0) {
                        e.preventDefault();
                        moveItem(idx, idx - 1, `move-${item.id}`, true);
                      } else if (
                        e.key === "ArrowDown" &&
                        idx < items.length - 1
                      ) {
                        e.preventDefault();
                        moveItem(idx, idx + 1, `down-${item.id}`, true);
                      } else if (e.key === "Home" && idx > 0) {
                        e.preventDefault();
                        moveItem(idx, 0, `move-${item.id}`, true);
                      } else if (e.key === "End" && idx < items.length - 1) {
                        e.preventDefault();
                        moveItem(
                          idx,
                          items.length - 1,
                          `down-${item.id}`,
                          true,
                        );
                      }
                    }}
                    className={`btn-icon h-9 w-9 cursor-grab active:cursor-grabbing ${BTN_FOCUS}`}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <circle cx="5.5" cy="4" r="1.2" />
                      <circle cx="10.5" cy="4" r="1.2" />
                      <circle cx="5.5" cy="8" r="1.2" />
                      <circle cx="10.5" cy="8" r="1.2" />
                      <circle cx="5.5" cy="12" r="1.2" />
                      <circle cx="10.5" cy="12" r="1.2" />
                    </svg>
                  </button>
                )}
              </div>
              <Link
                href={`/animes/${item.anime.slug}`}
                aria-label={item.anime.title}
                className="h-24 w-16 shrink-0 bg-slate/30"
              >
                {item.anime.coverImage ? (
                  <AdaptiveImage
                    width={144}
                    height={216}
                    src={item.anime.coverImage}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : null}
              </Link>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/animes/${item.anime.slug}`}
                  className="font-display text-lg text-snow hover:text-ice"
                >
                  {item.anime.title}
                </Link>
                <div className="mt-1 flex flex-wrap gap-3 text-body-sm text-mist">
                  <span>
                    {item.anime.format === "MOVIE" ? "Filme" : "Anime"}
                  </span>
                  {item.anime.rating ? (
                    <span>Nota {item.anime.rating.toFixed(1)}</span>
                  ) : null}
                  {item.anime.episodeCount != null || item.anime.episodes ? (
                    <span>
                      {item.anime.episodeCount ??
                        item.anime.episodes?.length ??
                        0}{" "}
                      eps
                    </span>
                  ) : null}
                </div>
                {item.note ? (
                  <p className="mt-2 text-body-sm text-mist">“{item.note}”</p>
                ) : null}
              </div>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:grow [&>*]:px-3">
                <Link
                  href={`/animes/${item.anime.slug}`}
                  className={`btn-ghost ${BTN_FOCUS}`}
                >
                  Ver
                </Link>
                {list.canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      aria-busy={pending === "note-" + item.id}
                      className={`btn-ghost ${BTN_FOCUS}`}
                      onClick={() => {
                        const note = prompt(
                          "Nota do item (até 280 caracteres)",
                          item.note ?? "",
                        );
                        if (note !== null)
                          void updateItem(
                            "note-" + item.id,
                            api.editCommunityNote(slug, item.id, note),
                          );
                      }}
                    >
                      {pending === "note-" + item.id ? "Salvando…" : "Nota"}
                    </button>
                    {isReordering && (
                      <>
                        <button
                          type="button"
                          disabled={busy || idx === 0}
                          aria-busy={pending === "move-" + item.id}
                          aria-label={`Subir ${item.anime.title}`}
                          className={`btn-ghost ${BTN_FOCUS}`}
                          onClick={() =>
                            moveItem(idx, idx - 1, `move-${item.id}`)
                          }
                        >
                          {pending === "move-" + item.id ? "Movendo…" : "Subir"}
                        </button>
                        <button
                          type="button"
                          disabled={busy || idx === items.length - 1}
                          aria-busy={pending === "down-" + item.id}
                          aria-label={`Descer ${item.anime.title}`}
                          className={`btn-ghost ${BTN_FOCUS}`}
                          onClick={() =>
                            moveItem(idx, idx + 1, `down-${item.id}`)
                          }
                        >
                          {pending === "down-" + item.id ? "Movendo…" : "Descer"}
                        </button>
                      </>
                    )}
                  </>
                )}
                {list.canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-busy={pending === "remove-" + item.id}
                    className={`btn-ghost text-signal ${BTN_FOCUS}`}
                    onClick={() => {
                      if (confirm("Remover este título da Lista?"))
                        void updateItem(
                          "remove-" + item.id,
                          api.removeCommunityListItem(slug, item.id),
                        );
                    }}
                  >
                    {pending === "remove-" + item.id ? "Removendo…" : "Remover"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
