import { BlogPostContent } from "@/features/blog/pages";
import type { BlogPost } from "@/features/blog/types";
import type { PageProps } from "@/runtime/page";

export default function BlogPostPage({ data }: PageProps<{ post: BlogPost }>) {
  return <BlogPostContent post={data.post} />;
}
