import MangaReader from "@/features/manga/MangaReader";
import { normalizeChapterId } from "@/features/manga/chapter-id";

export default function MangaChapterPage({
  params,
}: {
  params: { slug: string; chapterId: string };
}) {
  const { slug, chapterId: routeChapterId } = params;
  const chapterId = normalizeChapterId(routeChapterId);
  return <MangaReader key={chapterId} slug={slug} chapterId={chapterId} />;
}
