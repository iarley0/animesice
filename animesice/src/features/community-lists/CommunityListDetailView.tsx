"use client";

import { AdaptiveImage } from "@/components/common/AdaptiveImage";

import { useEffect, useMemo, useState } from "react";
import { UserProfilePreview } from "@/features/social/components/UserProfilePreview";
import Link from "@/runtime/link";
import { api, ApiError } from "@/lib/api";
import type { CommunityListDetail } from "@/types";
import { PageTitle } from "@/components/ui/PageTitle";
import { Avatar } from "@/components/common/Avatar";
import { displayName } from "@/lib/displayName";
import { useAuth } from "@/lib/auth-context";

type SortMode = "manual" | "rating" | "recent";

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
  const busy = !!pending;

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
    if (!list || !user) return;
    notify("");
    setPending("like");
    try {
      const res = await api.toggleCommunityListLike(list.slug);
      setList({
        ...list,
        liked: res.liked,
        _count: {
          ...list._count,
          likes: list._count.likes + (res.liked ? 1 : -1),
        },
      });
    } catch {
      notify("Falha ao atualizar lista.");
    } finally {
      setPending("");
    }
  }
  async function toggleSave() {
    if (!list || !user) return;
    notify("");
    setPending("save");
    try {
      const res = await api.toggleCommunityListSave(list.slug);
      setList({
        ...list,
        saved: res.saved,
        _count: {
          ...list._count,
          saves: list._count.saves + (res.saved ? 1 : -1),
        },
      });
    } catch {
      notify("Falha ao atualizar lista.");
    } finally {
      setPending("");
    }
  }
  async function updateItem(
    action: string,
    request: Promise<CommunityListDetail>,
  ) {
    setPending(action);
    notify("");
    try {
      setList(await request);
      notify("Lista atualizada.");
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : "Falha ao atualizar a lista.",
      );
    } finally {
      setPending("");
    }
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

  const covers = list.items
    .map((i) => i.anime.coverImage)
    .filter(Boolean)
    .slice(0, 4) as string[];

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <div className="mb-6 grid gap-5 border border-hairline bg-panel p-4 rounded md:grid-cols-[220px_minmax(0,1fr)] [overflow-wrap:anywhere]">
        <div className="mx-auto grid w-full max-w-56 grid-cols-2 gap-1 self-start overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] bg-slate/30">
              {covers[i] ? (
                <AdaptiveImage
                  width={144}
                  height={216}
                  src={covers[i]}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : null}
            </div>
          ))}
        </div>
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
            <span>{list._count.items} títulos</span>
            <span>{list.views} views</span>
            <span>
              Atualizada em{" "}
              {new Date(list.updatedAt).toLocaleDateString("pt-BR")}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>*]:px-2 sm:[&>*]:px-4">
            <button
              className="btn-ghost"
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
              className="btn-ghost"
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
              className="btn-ghost"
              type="button"
              onClick={() => {
                navigator.clipboard
                  .writeText(window.location.href)
                  .then(() => notify("Link copiado."))
                  .catch(() => notify("Copie o endereço desta página."));
              }}
            >
              Compartilhar
            </button>
            {list.ownerId === user?.id && (
              <Link
                href={`/comunidade/listas/${list.slug}/editar`}
                className="btn-ice"
              >
                Editar
              </Link>
            )}
          </div>
          <p role="status" className="mt-2 text-body-sm text-ice empty:hidden">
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
            onClick={() => setSort(v)}
            aria-pressed={sort === v}
            className="btn-filter flex-1 px-2 sm:flex-none sm:px-3"
          >
            {l}
          </button>
        ))}
        <span className="basis-full font-mono text-caption sm:ml-2 sm:basis-auto uppercase tracking-wider text-mist">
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
            onClick={() => setTypeFilter(v)}
            aria-pressed={typeFilter === v}
            className="btn-filter flex-1 px-2 sm:flex-none sm:px-3"
          >
            {l}
          </button>
        ))}
        {list.canEdit && sort === "manual" && typeFilter === "ALL" && list.items.length > 1 && (
          <button
            type="button"
            onClick={() => setReordering((r) => !r)}
            aria-pressed={reordering}
            className="btn-filter sm:ml-auto"
          >
            {reordering ? "Concluir ordenação" : "Reordenar"}
          </button>
        )}
      </div>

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
              className="flex flex-wrap items-start gap-3 rounded border border-hairline bg-panel p-3 [overflow-wrap:anywhere]"
            >
              <div className="w-5 shrink-0 text-center font-mono text-caption text-mist">
                {idx + 1}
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
                <Link href={`/animes/${item.anime.slug}`} className="btn-ghost">
                  Ver
                </Link>
                {list.canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      aria-busy={pending === "note-" + item.id}
                      className="btn-ghost"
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
                    {list.canEdit && sort === "manual" && typeFilter === "ALL" && (reordering || items.length > 1) && (
                      <>
                        {idx > 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            aria-busy={pending === "move-" + item.id}
                            aria-label={`Subir ${item.anime.title}`}
                            className="btn-ghost cursor-pointer disabled:cursor-not-allowed"
                            onClick={() => {
                              const ids = items.map((i) => i.id);
                              [ids[idx], ids[idx - 1]] = [ids[idx - 1], ids[idx]];
                              void updateItem(
                                "move-" + item.id,
                                api.reorderCommunityListItems(slug, ids),
                              );
                            }}
                          >
                            {pending === "move-" + item.id ? "Movendo…" : "Subir"}
                          </button>
                        )}
                        {idx < items.length - 1 && (
                          <button
                            type="button"
                            disabled={busy}
                            aria-busy={pending === "down-" + item.id}
                            aria-label={`Descer ${item.anime.title}`}
                            className="btn-ghost cursor-pointer disabled:cursor-not-allowed"
                            onClick={() => {
                              const ids = items.map((i) => i.id);
                              [ids[idx], ids[idx + 1]] = [ids[idx + 1], ids[idx]];
                              void updateItem(
                                "down-" + item.id,
                                api.reorderCommunityListItems(slug, ids),
                              );
                            }}
                          >
                            {pending === "down-" + item.id ? "Movendo…" : "Descer"}
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
                {list.canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    aria-busy={pending === "remove-" + item.id}
                    className="btn-ghost text-signal"
                    onClick={() => {
                      if (confirm("Remover este título da lista?"))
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
