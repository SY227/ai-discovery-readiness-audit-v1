import type { PageDigest } from "@/lib/fetchPage";

export type SourceRole = "primary" | "supporting" | "competitor" | "context";

export interface SourceCatalogItem {
  source_id: string;
  title: string;
  url: string;
  role: SourceRole;
}

function toRole(role: PageDigest["role"]): SourceRole {
  if (role === "supplemental") return "supporting";
  return role;
}

export function buildSourceCatalog(pages: PageDigest[]): SourceCatalogItem[] {
  if (pages.length === 0) {
    return [
      {
        source_id: "1",
        title: "Provided context",
        url: "user://provided-context",
        role: "context",
      },
    ];
  }

  return pages.slice(0, 10).map((page, index) => ({
    source_id: String(index + 1),
    title: page.title?.slice(0, 180) || `Source ${index + 1}`,
    url: page.url,
    role: toRole(page.role),
  }));
}
