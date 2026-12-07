import { CONTENT_CACHE_TAG } from "@/lib/server/content-cache";
import { revalidatePath, revalidateTag } from "next/cache";

export function revalidateContentRoutes() {
  // Expire immediately: the first reader after a write must get fresh content.
  revalidateTag(CONTENT_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/posts");
  revalidatePath("/posts/[...mdxFullPath]", "page");
  revalidatePath("/category");
  revalidatePath("/category/[slug]", "page");
  revalidatePath("/admin/article");
  revalidatePath("/admin/category");
  revalidatePath("/api/categories");
}
