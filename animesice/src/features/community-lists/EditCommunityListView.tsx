"use client";

import { AdaptiveImage } from "@/components/common/AdaptiveImage";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { useRouter } from "@/runtime/navigation";
import { api, ApiError } from "@/lib/api";
import type { CommunityListDetail } from "@/types";
import { PageTitle } from "@/components/ui/PageTitle";
import { useAuth } from "@/lib/auth-context";

export function EditCommunityListView({ slug }: { slug: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [list, setList] = useState<CommunityListDetail | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [isCollaborative, setCollaborative] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");
  const saving = !!pending;
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [collabName, setCollabName] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .getCommunityList(slug)
      .then((data) => {
        if (cancelled) return;
        setList(data);
        setTitle(data.title);
        setDescription(data.description ?? "");
        setTags(data.tags.join(", "));
        setIsPublic(data.isPublic);
        setCollaborative(data.isCollaborative);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof ApiError ? err.message : "Erro ao carregar lista.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function run(action: string, change: () => Promise<void>) {
    if (saving) return;
    setPending(action);
    setError("");
    setMsg("");
    try {
      await change();
      setMsg("Lista atualizada.");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Não foi possível atualizar a lista.",
      );
    } finally {
      setPending("");
    }
  }

  function saveMeta(e: React.FormEvent) {
    e.preventDefault();
    void run("save", async () => {
      const updated = await api.updateCommunityList(slug, {
        title: title.trim(),
        description: description.trim(),
        isPublic,
        isCollaborative,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setList((prev) =>
        prev
          ? {
              ...prev,
              title: updated.title,
              description: updated.description,
              isPublic: updated.isPublic,
              isCollaborative: updated.isCollaborative,
              tags: updated.tags,
              updatedAt: updated.updatedAt,
            }
          : prev,
      );
    });
  }

  function move(index: number, direction: -1 | 1) {
    if (!list) return;
    const ids = list.items.map((i) => i.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run("move-" + ids[target], async () => {
      setList(await api.reorderCommunityListItems(slug, ids));
    });
  }

  function remove(itemId: string) {
    if (!confirm("Remover este título da lista?")) return;
    void run("remove-" + itemId, async () => {
      setList(await api.removeCommunityListItem(slug, itemId));
    });
  }

  function removeList() {
    if (!confirm("Excluir esta lista? Esta ação não pode ser desfeita."))
      return;
    void run("delete", async () => {
      await api.deleteCommunityList(slug);
      router.push("/comunidade/listas");
    });
  }

  if (loading)
    return (
      <div className="mx-auto max-w-shelf px-4 py-6 text-body-sm text-mist">
        Carregando...
      </div>
    );
  if (!user || !list || list.ownerId !== user.id)
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">
          Você não tem permissão para editar esta lista.
        </p>
      </div>
    );

  return (
    <div className="mx-auto max-w-shelf space-y-6 px-4 py-6">
      <PageTitle
        text="Editar lista"
        badge={
          <span className="whitespace-normal [overflow-wrap:anywhere]">
            {list.title}
          </span>
        }
      />
      <form
        onSubmit={saveMeta}
        className="max-w-lg space-y-3 rounded border border-hairline bg-panel p-4"
      >
        <div>
          <label
            htmlFor="list-title"
            className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist"
          >
            Título
          </label>
          <input
            className="field"
            id="list-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            minLength={3}
            maxLength={80}
            required
          />
        </div>
        <div>
          <label
            htmlFor="list-description"
            className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist"
          >
            Descrição
          </label>
          <textarea
            className="field"
            id="list-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            rows={4}
          />
        </div>
        <div>
          <label
            htmlFor="list-tags"
            className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist"
          >
            Tags
          </label>
          <input
            className="field"
            id="list-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="ação, drama"
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-snow">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-ice"
            checked={isCollaborative}
            onChange={(e) => setCollaborative(e.target.checked)}
          />{" "}
          Colaborativa (desativar remove colaboradores)
        </label>
        <label className="flex min-h-11 items-center gap-2 text-snow">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-ice"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
          />{" "}
          Lista pública
        </label>
        {error && (
          <p role="alert" className="text-body-sm text-signal">
            {error}
          </p>
        )}
        {msg && (
          <p role="status" className="text-body-sm text-ice">
            {msg}
          </p>
        )}
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <button
            className="btn-ice"
            disabled={saving || title.trim().length < 3}
            aria-busy={pending === "save"}
            type="submit"
          >
            {pending === "save" ? "Salvando…" : "Salvar"}
          </button>
          <Link href={`/comunidade/listas/${list.slug}`} className="btn-ghost">
            Ver lista
          </Link>
          <button
            type="button"
            disabled={saving}
            aria-busy={pending === "delete"}
            onClick={removeList}
            className="btn-ghost text-signal"
          >
            {pending === "delete" ? "Excluindo…" : "Excluir"}
          </button>
        </div>
      </form>

      {list.isCollaborative && list.ownerId === user.id && (
        <section className="border border-hairline bg-panel p-4">
          <h2 className="mb-3 font-display text-xl text-snow">Colaboradores</h2>
          <form
            className="grid gap-2 sm:flex sm:flex-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              if (!collabName.trim()) return;
              void run("invite", async () => {
                setList(
                  await api.addCommunityListCollaborator(
                    slug,
                    collabName.trim(),
                  ),
                );
                setCollabName("");
              });
            }}
          >
            <input
              className="field min-w-0 flex-1"
              value={collabName}
              onChange={(e) => setCollabName(e.target.value)}
              aria-label="Apelido do usuário"
              disabled={saving}
              placeholder="Apelido do usuário"
            />
            <button
              className="btn-ghost"
              disabled={saving || !collabName.trim()}
              aria-busy={pending === "invite"}
              type="submit"
            >
              {pending === "invite" ? "Convidando…" : "Convidar"}
            </button>
          </form>
          <div className="mt-3 space-y-2">
            {list.collaborators.length === 0 ? (
              <p className="text-body-sm text-mist">Nenhum colaborador.</p>
            ) : (
              list.collaborators.map((c) => (
                <div
                  key={c.userId}
                  className="flex flex-wrap items-center justify-between gap-2 text-body-sm text-mist"
                >
                  <span>{c.user.userName || c.user.name || c.userId}</span>
                  <button
                    className="btn-ghost"
                    type="button"
                    disabled={saving}
                    aria-busy={pending === "revoke-" + c.userId}
                    onClick={() =>
                      run("revoke-" + c.userId, async () => {
                        setList(
                          await api.removeCommunityListCollaborator(
                            slug,
                            c.userId,
                          ),
                        );
                      })
                    }
                  >
                    Remover
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-xl text-snow">
          Itens ({list.items.length})
        </h2>
        {list.items.length === 0 ? (
          <div className="border border-hairline bg-panel p-6 text-center">
            <p className="text-body-sm text-mist">
              Use “Adicionar à lista” nos animes para começar.
            </p>
            <Link href="/animes" className="btn-ghost mt-3 inline-flex">
              Explorar animes
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {list.items.map((item, index) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-3 border border-hairline bg-panel p-3"
              >
                <span className="font-mono text-caption text-mist">
                  {index + 1}
                </span>
                <div className="h-16 w-11 bg-slate/30">
                  {item.anime.coverImage ? (
                    <AdaptiveImage
                      width={144}
                      height={216}
                      src={item.anime.coverImage}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <Link
                  href={`/animes/${item.anime.slug}`}
                  className="min-w-0 flex-1 [overflow-wrap:anywhere] font-display text-lg text-snow hover:text-ice"
                >
                  {item.anime.title}
                </Link>
                <div className="flex w-full gap-2 sm:w-auto">
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Subir ${item.anime.title}`}
                    aria-busy={pending === "move-" + item.id}
                    onClick={() => move(index, -1)}
                    disabled={saving || index === 0}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={`Descer ${item.anime.title}`}
                    aria-busy={pending === "move-" + item.id}
                    onClick={() => move(index, 1)}
                    disabled={saving || index === list.items.length - 1}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="btn-ghost grow text-signal"
                    disabled={saving}
                    aria-busy={pending === "remove-" + item.id}
                    onClick={() => remove(item.id)}
                  >
                    {pending === "remove-" + item.id ? "Removendo…" : "Remover"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
