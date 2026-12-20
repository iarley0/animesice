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
  const [saving, setSaving] = useState(false);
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

  async function saveMeta(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMsg("");
    try {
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
      setMsg("Lista atualizada.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    if (!list) return;
    const ids = list.items.map((i) => i.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      setList(await api.reorderCommunityListItems(slug, ids));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao reordenar.");
    }
  }

  async function remove(itemId: string) {
    if (!confirm("Remover este título da lista?")) return;
    try {
      setList(await api.removeCommunityListItem(slug, itemId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao remover item.");
    }
  }

  async function removeList() {
    if (!confirm("Excluir esta lista? Esta ação não pode ser desfeita."))
      return;
    try {
      await api.deleteCommunityList(slug);
      router.push("/comunidade/listas");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Erro ao excluir lista.",
      );
    }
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
      <PageTitle text="Editar lista" badge={list.title} />
      <form
        onSubmit={saveMeta}
        className="max-w-lg space-y-3 border border-hairline bg-panel p-4"
      >
        <div>
          <label className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
            Título
          </label>
          <input
            className="field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div>
          <label className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
            Descrição
          </label>
          <textarea
            className="field"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            rows={4}
          />
        </div>
        <div>
          <label className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
            Tags
          </label>
          <input
            className="field"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="ação, drama"
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-snow">
          <input
            type="checkbox"
            checked={isCollaborative}
            onChange={(e) => setCollaborative(e.target.checked)}
          />{" "}
          Colaborativa (desativar remove colaboradores)
        </label>
        <label className="flex items-center gap-2 text-body-sm text-mist">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
          />{" "}
          Lista pública
        </label>
        {error && <p className="text-body-sm text-signal">{error}</p>}
        {msg && <p className="text-body-sm text-ice">{msg}</p>}
        <div className="flex gap-2">
          <button className="btn-ghost" disabled={saving} type="submit">
            {saving ? "Salvando..." : "Salvar"}
          </button>
          <Link href={`/comunidade/listas/${list.slug}`} className="btn-ghost">
            Ver lista
          </Link>
          <button
            type="button"
            onClick={removeList}
            className="btn-ghost text-signal"
          >
            Excluir
          </button>
        </div>
      </form>

      {list.isCollaborative && list.ownerId === user.id && (
        <section className="border border-hairline bg-panel p-4">
          <h2 className="mb-3 font-display text-xl text-snow">Colaboradores</h2>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!collabName.trim()) return;
              try {
                setList(
                  await api.addCommunityListCollaborator(
                    slug,
                    collabName.trim(),
                  ),
                );
                setCollabName("");
              } catch (err) {
                setError(
                  err instanceof ApiError
                    ? err.message
                    : "Erro ao adicionar colaborador.",
                );
              }
            }}
          >
            <input
              className="field min-w-0 flex-1"
              value={collabName}
              onChange={(e) => setCollabName(e.target.value)}
              placeholder="Apelido do usuário"
            />
            <button className="btn-ghost" type="submit">
              Convidar
            </button>
          </form>
          <div className="mt-3 space-y-2">
            {list.collaborators.length === 0 ? (
              <p className="text-body-sm text-mist">Nenhum colaborador.</p>
            ) : (
              list.collaborators.map((c) => (
                <div
                  key={c.userId}
                  className="flex items-center justify-between text-body-sm text-mist"
                >
                  <span>{c.user.userName || c.user.name || c.userId}</span>
                  <button
                    className="btn-ghost"
                    onClick={async () => {
                      try {
                        setList(
                          await api.removeCommunityListCollaborator(
                            slug,
                            c.userId,
                          ),
                        );
                      } catch (err) {
                        setError(
                          err instanceof ApiError
                            ? err.message
                            : "Erro ao remover colaborador.",
                        );
                      }
                    }}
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
                  className="flex-1 font-display text-lg text-snow hover:text-ice"
                >
                  {item.anime.title}
                </Link>
                <button
                  className="btn-ghost"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                >
                  ↑
                </button>
                <button
                  className="btn-ghost"
                  onClick={() => move(index, 1)}
                  disabled={index === list.items.length - 1}
                >
                  ↓
                </button>
                <button
                  className="btn-ghost text-signal"
                  onClick={() => remove(item.id)}
                >
                  Remover
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
