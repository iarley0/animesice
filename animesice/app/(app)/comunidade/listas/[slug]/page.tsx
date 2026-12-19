import { CommunityListDetailView } from "@/features/community-lists/CommunityListDetailView";

export default async function CommunityListDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <CommunityListDetailView slug={(await params).slug} />;
}
