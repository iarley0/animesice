import { EditCommunityListView } from "@/features/community-lists/EditCommunityListView";

export default function EditCommunityListPage({
  params,
}: {
  params: { slug: string };
}) {
  return <EditCommunityListView slug={params.slug} />;
}
