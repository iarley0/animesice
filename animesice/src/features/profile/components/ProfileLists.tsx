"use client";

import { useEffect, useState } from "react";
import { PaginationControls } from "@/components/ui/PaginationControls";
import { useAuth } from "@/lib/auth-context";
import Link from "@/runtime/link";
import { api } from "@/lib/api";
import type { CommunityListSummary } from "@/types";
import { ListMosaic } from "@/features/community-lists/ListMosaic";
import { formatPtCount } from "@/features/community-lists/logic";

export function ProfileLists({ userName }: { userName: string }) {
  const { user } = useAuth();
  const isSelf = user?.id === userName || user?.userName === userName;
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [error, setError] = useState(false);
  const [items, setItems] = useState<CommunityListSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    api
      .getUserCommunityLists(userName, page, 24)
      .then((res) => {
        if (!cancelled) {
          setItems(res.data ?? []);
          setPages(res.meta.totalPages);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userName, page]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl text-snow">Listas</h2>
        {isSelf && (
          <Link href="/comunidade/listas/nova" className="btn-ice">
            Criar lista
          </Link>
        )}
      </div>
      {error ? (
        <p role="alert">Não foi possível obter as listas.</p>
      ) : loading ? (
        <p className="text-body-sm text-mist">Carregando listas...</p>
      ) : items.length === 0 ? (
        <div className="border border-hairline bg-panel p-6 text-center">
          <p className="text-body-sm text-mist">Nenhuma lista pública ainda.</p>
          {isSelf && (
            <Link
              href="/comunidade/listas/nova"
              className="btn-ice mt-3"
            >
              Criar primeira lista
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((list) => (
            <Link
              key={list.id}
              href={`/comunidade/listas/${list.slug}`}
              className="min-w-0 rounded border border-hairline bg-panel p-4 transition-colors hover:border-ice/50 active:bg-ice/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none [overflow-wrap:anywhere]"
            >
              <ListMosaic list={list} layout="row" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg text-snow">{list.title}</p>
                  {list.description ? (
                    <p className="mt-1 line-clamp-2 text-body-sm text-mist">
                      {list.description}
                    </p>
                  ) : null}
                </div>
                <span className="border border-hairline px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-mist">
                  {list.isPublic ? "Pública" : "Privada"}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-body-sm text-mist">
                <span>{formatPtCount(list._count.items, "título", "títulos")}</span>
                <span>{formatPtCount(list._count.likes, "curtida", "curtidas")}</span>
                <span>{formatPtCount(list._count.saves, "salvo", "salvos")}</span>
                <span>{list.views} views</span>
              </div>
            </Link>
          ))}
        </div>
      )}
      <PaginationControls
        page={page}
        totalPages={pages}
        onPageChange={setPage}
        busy={loading}
        label="Listas do perfil"
      />
    </section>
  );
}
