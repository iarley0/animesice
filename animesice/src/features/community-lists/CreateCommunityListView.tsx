"use client";

import { useState } from "react";
import { useRouter } from "@/runtime/navigation";
import { PageTitle } from "@/components/ui/PageTitle";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import Link from "@/runtime/link";

export function CreateCommunityListView() {
  const { user } = useAuth();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isCollaborative, setCollaborative] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [tags, setTags] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const list = await api.createCommunityList({
        title: title.trim(),
        description: description.trim(),
        isPublic,
        isCollaborative,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      router.push(`/comunidade/listas/${list.slug}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao criar lista.");
    } finally {
      setLoading(false);
    }
  }

  if (!user)
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <p className="text-body-sm text-mist">
          <Link href="/login" className="text-ice underline">
            Entre
          </Link>{" "}
          para criar uma lista.
        </p>
      </div>
    );

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <PageTitle text="Criar lista" badge="curadoria" />
      <form
        onSubmit={submit}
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
            placeholder="Ex: Isekais subestimados"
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
            placeholder="O que essa lista reúne?"
          />
        </div>
        <div>
          <label className="mb-1 block font-mono text-caption uppercase tracking-wider text-mist">
            Tags (separadas por vírgula)
          </label>
          <input
            className="field"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="ação, drama, filmes"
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
        <button className="btn-ghost" disabled={loading} type="submit">
          {loading ? "Criando..." : "Criar lista"}
        </button>
      </form>
    </div>
  );
}
