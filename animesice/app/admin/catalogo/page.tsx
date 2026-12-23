"use client";

import { useEffect, useReducer, useState } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api, ApiError } from "@/lib/api";
import type { AdminAnimeIssueFilter } from "@/lib/api";
import { isPrivileged } from "@/lib/role";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { SearchField } from "@/components/ui/SearchField";
import type { Anime, Paginated } from "@/types";

type AdminAnime = Anime & {
  _count: { episodes: number };
  brokenEpisodes?: number;
  catalogUnpublished?: boolean;
  anilistId?: number | null;
};

const PAGE_SIZE = 50;

const ISSUE_FILTERS: Array<{ value: "" | AdminAnimeIssueFilter; label: string }> = [
  { value: "", label: "Todos" },
  { value: "broken_episodes", label: "Com eps quebrados" },
  { value: "no_episodes", label: "Sem episódios" },
  { value: "catalog_unpublished", label: "Despublicados" },
  { value: "no_anilist", label: "Sem AniList" },
];

export default function AdminCatalogoPage() {
  const { user } = useAuth();
  const [animes, setAnimes] = useState<AdminAnime[]>([]);
  const [meta, setMeta] = useState<Paginated<AdminAnime>["meta"] | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [issue, setIssue] = useState<"" | AdminAnimeIssueFilter>("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmSlug, setConfirmSlug] = useState<string | null>(null);

  const [revision, reload] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!isPrivileged(user)) return;
    let active = true;
    setError(null);
    const timer = setTimeout(() => {
      api.adminListAnimes(page, PAGE_SIZE, search || undefined, true, issue || undefined)
        .then((res) => {
          if (!active) return;
          setAnimes(res.data);
          setMeta(res.meta);
        })
        .catch((e) => {
          if (active) setError(e instanceof ApiError ? e.message : "Erro ao carregar animes.");
        });
    }, search ? 350 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, page, search, issue, revision]);

  function handleSearchChange(value: string) {
    setSearch(value);
    setPage(1);
  }

  function handleIssueChange(next: "" | AdminAnimeIssueFilter) {
    setIssue(next);
    setPage(1);
  }

  async function deleteAnime(slug: string) {
    setDeleting(slug);
    setError(null);
    try {
      await api.adminDeleteAnime(slug);
      await api.revalidateAdminCache(slug);
      setConfirmSlug(null);
      if (animes.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Erro ao deletar anime.");
    } finally {
      setDeleting(null);
    }
  }

  const totalPages = meta?.totalPages ?? 1;
  const total = meta?.total ?? 0;

  return (
    <>
      <h1 className="font-display text-display-xl text-snow">Gerenciar Catálogo</h1>
      <p className="mt-1 text-body-sm text-mist">Listar, cadastrar, editar e remover animes e episódios.</p>

      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/admin/create" className="btn-ice">
          + Criar anime manual
        </Link>
        <Link href="/admin/import" className="btn-ghost">
          Importar do AniList
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Filtros rápidos de saúde do catálogo">
        {ISSUE_FILTERS.map((chip) => {
          const active = issue === chip.value;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleIssueChange(chip.value)}
              aria-pressed={active}
              className={active ? "btn-ice text-caption" : "btn-ghost text-caption"}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        <h2 className="shelf-label">
          Animes <span className="shelf-label-data">{total}</span>
        </h2>
        <SearchField
          placeholder="Buscar por título ou slug…"
          aria-label="Buscar por título ou slug"
          value={search}
          onChange={(e) => handleSearchChange(e.target.value)}
          containerClassName="w-full sm:ml-auto sm:max-w-xs"
        />
      </div>

      {error ? (
        <p className="mt-4 border border-signal/40 bg-signal/10 p-3 text-body-sm text-signal">{error}</p>
      ) : animes.length === 0 ? (
        <p className="mt-4 text-body-sm text-mist">{search ? `Nenhum anime encontrado para "${search}".` : "Catálogo vazio. Crie um anime manualmente ou importe pelo AniList."}</p>
      ) : (
        <>
          <div className="mt-4 border border-hairline md:overflow-x-auto md:border-0">
            <table className="admin-table admin-table-responsive">
              <thead>
                <tr className="border-b border-hairline text-caption uppercase tracking-wider text-mist">
                  <th className="py-2 pr-4 font-semibold">Título</th>
                  <th className="py-2 pr-4 font-semibold">Slug</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 text-right font-semibold">Eps</th>
                  <th className="py-2 pr-4 font-semibold">Ver</th>
                  <th className="py-2 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody className="font-sans text-body-sm">
                {animes.map((a) => (
                  <tr key={a.id} className="border-b border-hairline/60 align-middle">
                    <td data-label="Título" className="py-2 pr-4 text-mist">
                      <Link href={`/admin/edit/${a.slug}`} className="transition-colors hover:text-ice" title={`Editar episódios de ${a.title}`}>
                        {a.title}
                      </Link>
                    </td>
                    <td data-label="Slug" className="py-2 pr-4">
                      <code className="text-mist">{a.slug}</code>
                    </td>
                    <td data-label="Status" className="py-2 pr-4 text-mist">
                      {a.status}
                    </td>
                    <td data-label="Episódios" className="py-2 pr-4 text-right font-display tabular-nums text-mist md:text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <span>{a._count.episodes}</span>
                        {(a.brokenEpisodes ?? 0) > 0 && (
                          <span className="badge badge-signal" title={`${a.brokenEpisodes} episódio(s) quebrado(s)`}>
                            {a.brokenEpisodes} quebrado{a.brokenEpisodes === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-label="Ver" className="py-2 pr-4">
                      <Link href={`/animes/${a.slug}`} className="text-ice transition-colors hover:opacity-70">
                        detalhe
                      </Link>
                    </td>
                    <td data-label="Ações" className="py-2">
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/admin/edit/${a.slug}`} className="admin-tab" title="Editar anime">
                          editar
                        </Link>
                        <Link href={`/admin/create-episode/${a.slug}`} className="admin-tab" title="Criar episódio">
                          + ep
                        </Link>
                        {confirmSlug === a.slug ? (
                          <>
                            <button onClick={() => deleteAnime(a.slug)} disabled={deleting === a.slug} className="admin-tab text-signal">
                              {deleting === a.slug ? "..." : "confirmar?"}
                            </button>
                            <button onClick={() => setConfirmSlug(null)} className="admin-tab">
                              cancelar
                            </button>
                          </>
                        ) : (
                          <button onClick={() => setConfirmSlug(a.slug)} className="admin-tab text-signal" title="Deletar anime">
                            deletar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            label="Paginação do catálogo"
          />
        </>
      )}
    </>
  );
}
