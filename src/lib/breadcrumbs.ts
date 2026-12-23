import { localizedPath } from "@/lib/locale-routing";
import { absoluteUrl } from "@/lib/site-url";

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export function buildBreadcrumbList(items: BreadcrumbItem[], languageCode: string) {
  const last = items[items.length - 1];
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(localizedPath(last?.path ?? "/", languageCode))}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(localizedPath(item.path, languageCode)),
    })),
  };
}
