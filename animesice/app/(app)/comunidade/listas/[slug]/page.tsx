import { CommunityListDetailView } from "@/features/community-lists/CommunityListDetailView";

export default function CommunityListDetailPage({
  params,
}: {
  params: { slug: string };
}) {
  return <CommunityListDetailView slug={params.slug} />;
}
