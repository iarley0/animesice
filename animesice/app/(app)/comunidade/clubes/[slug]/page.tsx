import { AnimeClubDetailView } from "@/features/anime-clubs/AnimeClubDetailView";
export default function AnimeClubPage({ params }: { params: { slug: string } }) {
  return <AnimeClubDetailView slug={params.slug} />;
}
