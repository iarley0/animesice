import { BlogIndexPage } from "@/features/blog/pages";
import type { BlogPost } from "@/features/blog/types";
import type { PageProps } from "@/runtime/page";

export default function BlogPage({ data }: PageProps<{ posts: BlogPost[] }>) {
  return <BlogIndexPage posts={data.posts} />;
}
