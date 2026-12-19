import { EditCommunityListView } from "@/features/community-lists/EditCommunityListView";

export default async function EditCommunityListPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <EditCommunityListView slug={(await params).slug} />;
}
