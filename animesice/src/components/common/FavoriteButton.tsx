"use client";

import { useState, useEffect } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { HeartIcon } from "@/components/ui/icons";
import { ClickSpark } from "@/components/core/ClickSpark";

interface FavoriteButtonProps {
  slug: string;
}

export function FavoriteButton({ slug }: FavoriteButtonProps) {
  const { user } = useAuth();
  const [favorited, setFavorited] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    api.checkFavorite(slug)
      .then((data) => { if (!cancelled) setFavorited(data.favorited); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug, user]);

  async function handleToggle() {
    if (!user || loading) return;
    setLoading(true);
    setError(false);
    try {
      const res = await api.toggleFavorite(slug);
      setFavorited(res.favorited);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  // Faísca de gelo no clique — micro-interação da ação de favoritar.
  if (!user) {
    return (
      <ClickSpark className="min-w-0">
        <Link href="/entrar" className="btn-ghost w-full px-2 sm:px-4 lg:w-auto">
          <HeartIcon filled={false} />
          Favoritar
        </Link>
      </ClickSpark>
    );
  }

  return (
    <ClickSpark className="min-w-0">
      <button
        type="button"
        aria-pressed={favorited}
        aria-busy={loading}
        onClick={handleToggle}
        disabled={loading}
        className="btn-ghost w-full px-2 sm:px-4 lg:w-auto"
      >
        <HeartIcon filled={favorited} />
        {loading ? "Aguarde…" : favorited ? "Favoritado" : "Favoritar"}
      </button>
      {error && <p role="alert" className="text-caption text-signal">Tente novamente.</p>}
    </ClickSpark>
  );
}
