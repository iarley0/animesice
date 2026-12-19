import { FeedView } from "@/features/social/feed";
import type { FeedItem, Paginated } from "@/types";
import type { PageProps } from "@/runtime/page";

const LIMIT = 20;

/**
 * Feed da comunidade — primeira página renderizada no servidor,
 * então o mobile não espera o fetch pós-hidratação (LCP imediato). A
 * paginação e o escopo "Seguindo" continuam client-side no FeedView.
 */
export default function FeedPage({ data }: PageProps<{ feed: Paginated<FeedItem> | null }>) {
  return (
    <FeedView
      initialItems={data.feed?.data ?? []}
      initialTotalPages={data.feed?.meta?.totalPages ?? 1}
    />
  );
}
