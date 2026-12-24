"use client";

export type ProfileTab =
  | "overview"
  | "activity"
  | "ratings"
  | "collection"
  | "favorites"
  | "gacha"
  | "wishlist"
  | "lists"
  | "likes"
  | "following"
  | "followers";

const TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: "overview", label: "Visão geral" },
  { id: "activity", label: "Atividade" },
  { id: "ratings", label: "Notas" },
  { id: "collection", label: "Lista pessoal" },
  { id: "favorites", label: "Favoritos" },
  { id: "gacha", label: "Cartas" },
  { id: "wishlist", label: "Wishlist" },
  { id: "lists", label: "Listas" },
  { id: "likes", label: "Curtidas" },
  { id: "following", label: "Seguindo" },
  { id: "followers", label: "Seguidores" },
];

/**
 * ProfileNav — navegação do perfil. Visual de canal (mono, ice no ativo),
 * rolável horizontalmente no mobile para nunca quebrar em duas linhas.
 */
export function ProfileNav({
  active,
  onNavigate,
}: {
  active: ProfileTab;
  onNavigate: (tab: ProfileTab) => void;
}) {
  return (
    <nav
      aria-label="Seções do perfil"
      className="scrollbar-none -mx-4 overflow-x-auto border-b border-hairline px-4"
    >
      <div className="flex min-w-max gap-1">
        {TABS.map((t) => {
          const isActive = active === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative min-h-11 cursor-pointer whitespace-nowrap active:bg-ice/10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ice motion-reduce:transition-none px-4 py-3 font-mono text-body-sm uppercase tracking-wider transition-colors ${
                isActive ? "text-ice" : "text-mist hover:text-snow"
              }`}
            >
              {t.label}
              {isActive && (
                <span className="absolute inset-x-3 -bottom-px h-0.5 bg-ice" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
