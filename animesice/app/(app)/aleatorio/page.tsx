import type { Anime } from "@/types";
import type { PageProps } from "@/runtime/page";

export default function AleatorioPage({ data }: PageProps<{ anime: Anime | null }>) {
  if (!data.anime) {
    return (
      <div className="mx-auto max-w-shelf px-4 py-6">
        <h1 className="shelf-label">Nenhum anime disponível</h1>
        <p className="text-body-sm text-mist">Cadastre animes no painel admin primeiro.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-shelf px-4 py-6">
      <h1 className="shelf-label">{data.anime.title}</h1>
    </div>
  );
}
