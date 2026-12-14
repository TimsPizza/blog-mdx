import { Container, Section } from "@/components/craft";
import { PostsExplorer } from "@/components/posts/posts-explorer";
import { getPostListingData } from "@/lib/api";
import { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Articles",
  description: "A collection of all articles on the site.",
};

export default async function PostsPage() {
  const { posts, categories } = await getPostListingData().match(
    (data) => data,
    () => ({ posts: [], categories: [] }),
  );

  return (
    <Section className="py-2 md:py-4">
      <Container className="flex flex-col gap-6 px-4">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
          Articles
        </h1>
        <PostsExplorer posts={posts} categories={categories} />
      </Container>
    </Section>
  );
}
