import ArticleAdminClient, {
  type ArticleListItem,
} from "@/components/admin/article-list";
import { listDocuments } from "@/lib/server/content-store";
import { mapDocToPost } from "@/lib/server/posts";

export const dynamic = "force-dynamic";

export default async function AdminArticlePage() {
  const docs = await listDocuments().match(
    (items) => items,
    () => [],
  );
  const items: ArticleListItem[] = docs.map((doc) => {
    const post = mapDocToPost(doc);
    return {
      path: post.path,
      title: post.title,
      excerpt: post.excerpt,
      date: post.date,
      tags: post.tags,
      categories: post.categories,
      status: post.status,
    };
  });

  return <ArticleAdminClient initialItems={items} totalCount={items.length} />;
}
