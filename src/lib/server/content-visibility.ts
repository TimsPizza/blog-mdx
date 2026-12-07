import { type MdxDocument } from "@/lib/api/types";

export function isPublicCategory(category: string): boolean {
  return category !== "archived";
}

export function isPublicDocument(doc: MdxDocument): boolean {
  return (
    doc.meta.status !== "archived" &&
    isPublicCategory(doc.path.split("/")[0])
  );
}
