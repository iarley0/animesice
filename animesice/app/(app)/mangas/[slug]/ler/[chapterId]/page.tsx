import MangaReader from "@/features/manga/MangaReader";
import { normalizeChapterId } from "@/features/manga/chapter-id";

export default async function MangaChapterPage({
  params,
}: {
  params: Promise<{ slug: string; chapterId: string }>;
}) {
  const { slug, chapterId: routeChapterId } = await params;
  const chapterId = normalizeChapterId(routeChapterId);
  return <MangaReader key={chapterId} slug={slug} chapterId={chapterId} />;
}
