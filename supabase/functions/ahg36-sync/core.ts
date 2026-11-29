import { parseHTML } from "npm:linkedom@0.18.12";

export const artist = "Zbigniew Cortez Zając";
const origin = "https://www.ahg36.com";
const shop = `${origin}/shop-online/?artist=${encodeURIComponent(artist)}`;
const archive = `${origin}/artist-archive-paintings/?artist_id=271&artist_name=Zbigniew_Cortez_Zaj%C4%85c`;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export type Product = { id: string; url: string; title: string; author: string; size: string | null; status: "available" | "sold"; price: number | null; currency: string | null; quantity: number | null; raw_data: string; title_verified?: boolean };
type Artwork = { id: string; title: string | null; size: string | null; author: string | null };
type Link = { id: string; artwork_id: string; external_product_id: string | null; external_url: string | null; sync_enabled: boolean };
export type IgnoredProduct = { external_product_id: string; external_url: string | null };

function normalize(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("pl").replace(/\s+/g, " ").trim();
}
function dimensions(value: string | null) {
  const match = value?.replace(/,/g, ".").match(/(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)/);
  return match ? `${Number(match[1])}x${Number(match[2])}` : null;
}
function canonicalUrl(value: string) {
  const url = new URL(value, origin);
  if (url.origin !== origin || !url.pathname.startsWith("/modern-art-painting/")) throw new Error("Unexpected product URL");
  return url.origin + url.pathname.replace(/\/?$/, "/");
}

export function parseCards(html: string): Product[] {
  const { document } = parseHTML(`<html><body>${html}</body></html>`);
  const cards = Array.from(document.querySelectorAll(".shp_item"));
  return cards.map((card) => {
    const id = card.querySelector("[data-postid]")?.getAttribute("data-postid");
    const link = card.querySelector(".shp_title a");
    const title = link?.textContent?.trim();
    const author = card.querySelector(".shp_author")?.textContent?.trim();
    const href = link?.getAttribute("href");
    if (!id || !/^\d+$/.test(id) || !title || !href || !author || normalize(author) !== normalize(artist)) throw new Error("Invalid or foreign product card");
    const priceText = card.querySelector(".shp_price")?.textContent?.trim() ?? "";
    const priceMatch = priceText.match(/^([\d\s\u00a0.,]+)\s*(zł|PLN)$/i);
    const price = priceMatch ? Number(priceMatch[1].replace(/[\s\u00a0.]/g, "").replace(",", ".")) : null;
    if (price !== null && (!Number.isFinite(price) || price < 0)) throw new Error("Invalid price");
    const sold = /^(sold|sprzedan[yoa])$/i.test(priceText) || !!card.querySelector(".sold, .out-of-stock");
    return { id, url: canonicalUrl(href), title, author, size: card.querySelector(".shp_size")?.textContent?.trim() || null,
      status: sold ? "sold" : "available", price, currency: price === null ? null : "PLN", quantity: null, raw_data: card.outerHTML };
  });
}

export async function fetchOffer(fetcher = fetch, wait = pause): Promise<Product[]> {
  async function get(url: string) {
    const response = await fetcher(url, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "CortezPortfolioSync/1.0" } });
    if (!response.ok) throw new Error(`AHG36 HTTP ${response.status}`);
    return response;
  }
  const initial = await (await get(shop)).text();
  const { document } = parseHTML(initial);
  const grid = document.querySelector("#shp_grid");
  if (!grid || !document.querySelector("#shp_more") || !initial.includes("ahg_shop_more")) throw new Error("Unrecognised AHG36 listing");
  const products = parseCards(grid.outerHTML);
  if (products.length !== 30) throw new Error("Cannot verify first page completeness");
  let more = true;
  for (let offset = 30, page = 0; more; offset += 30, page++) {
    if (page >= 10) throw new Error("Page limit exceeded; listing is incomplete");
    await wait(10000); // AHG36 robots.txt: Crawl-delay: 10
    const url = new URL("/wp-admin/admin-ajax.php", origin);
    for (const [key, value] of Object.entries({ artist, action: "ahg_shop_more", mode: "shop", offset: String(offset), count: "30" })) url.searchParams.set(key, value);
    const data = await (await get(url.toString())).json();
    if (typeof data?.html !== "string" || typeof data?.more !== "boolean") throw new Error("Invalid AHG36 pagination response");
    const cards = parseCards(data.html);
    if (data.html.trim() && cards.length === 0) throw new Error("Unrecognised AHG36 product page");
    if ((data.more && cards.length !== 30) || cards.length > 30) throw new Error("Incomplete AHG36 page");
    products.push(...cards);
    more = data.more;
  }
  if (new Set(products.map((p) => p.id)).size !== products.length || new Set(products.map((p) => p.url)).size !== products.length) throw new Error("Duplicate product in AHG36 listing");
  return products;
}

export function parseArchive(html: string): Product[] {
  if (!/<\/html\s*>/i.test(html)) throw new Error("Incomplete AHG36 archive response");
  const { document } = parseHTML(html);
  const heading = document.querySelector("h1.page_title")?.textContent?.trim();
  const archiveHeading = Array.from(document.querySelectorAll("h3")).some((h) => normalize(h.textContent ?? "") === "archive paintings");
  const grid = document.querySelector("#load_search");
  if (!grid || !heading || normalize(heading) !== normalize(artist) || !archiveHeading) throw new Error("Unrecognised AHG36 archive");
  if (grid.querySelector('[rel="next"], .pagination, #loadMore, .load-more')) throw new Error("Unsupported archive pagination");
  const cards = Array.from(grid.querySelectorAll(".g_offers_image"));
  if (!cards.length || grid.querySelectorAll(".status_sold").length !== cards.length) throw new Error("Incomplete or ambiguous archive");
  const products: Product[] = cards.map((card) => {
    const id = card.querySelector("[data-postid]")?.getAttribute("data-postid");
    const href = card.querySelector(".image_wrap a")?.getAttribute("href");
    const sold = card.querySelector(".status_sold")?.textContent?.trim();
    if (!id || !/^\d+$/.test(id) || card.getAttribute("id") !== `btn_${id}` || !href || normalize(sold ?? "") !== "sold") {
      throw new Error("Invalid archive product");
    }
    return { id, url: canonicalUrl(href), title: `AHG36 #${id}`, title_verified: false, author: artist,
      size: card.querySelector(".the_size")?.textContent?.trim() || null, status: "sold",
      price: null, currency: null, quantity: null, raw_data: card.outerHTML };
  });
  if (new Set(products.map((p) => p.id)).size !== products.length || new Set(products.map((p) => p.url)).size !== products.length) throw new Error("Duplicate archive product");
  return products;
}

export async function fetchCatalog(fetcher = fetch, wait = pause) {
  const offer = await fetchOffer(fetcher, wait);
  await wait(10000);
  const response = await fetcher(archive, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "CortezPortfolioSync/1.0" } });
  if (!response.ok) throw new Error(`AHG36 archive HTTP ${response.status}`);
  return { offer, archive: parseArchive(await response.text()) };
}

export function filterIgnoredProducts(products: Product[], ignored: IgnoredProduct[], links: Link[]) {
  if (!ignored.length) return products;
  const linkedIds = new Set(links.map((link) => link.external_product_id).filter((id): id is string => !!id));
  const linkedUrls = new Set(links.map((link) => link.external_url).filter((url): url is string => !!url));
  const ignoredIds = new Set(ignored.map((item) => item.external_product_id));
  const ignoredUrls = new Set(ignored.map((item) => item.external_url).filter((url): url is string => !!url));
  return products.filter((product) =>
    linkedIds.has(product.id) || linkedUrls.has(product.url) || (!ignoredIds.has(product.id) && !ignoredUrls.has(product.url)));
}

export function matchProducts(products: Product[], links: Link[], artworks: Artwork[], authorIds: string[], translations: { artwork_id: string; title: string | null }[]) {
  const observations: Record<string, unknown>[] = [];
  const review: Record<string, unknown>[] = [];
  const claimed = new Map<string, Product>();
  const blocked = new Set<string>();
  const protectedArtworks = new Set<string>();
  for (const product of products) {
    const byId = links.filter((link) => link.external_product_id === product.id);
    const byUrl = links.filter((link) => link.external_url && canonicalUrl(link.external_url) === product.url);
    const matchingLinks = [...new Map([...byId, ...byUrl].map((link) => [link.id, link])).values()];
    if (matchingLinks.length > 1) { matchingLinks.forEach((item) => protectedArtworks.add(item.artwork_id)); review.push({ product, reason: "Sprzeczne powiązania ID i URL" }); continue; }
    const link = matchingLinks[0];
    if (link && !link.sync_enabled) continue;
    if (link?.external_product_id && link.external_product_id !== product.id) {
      protectedArtworks.add(link.artwork_id);
      review.push({ product, reason: "URL wskazuje na inny identyfikator produktu" });
      continue;
    }
    let artworkId = link?.artwork_id;
    if (!link) {
      if (product.title_verified === false) {
        review.push({ product, reason: "Archiwum nie podaje tytułu; wymagane powiązanie ręczne" });
        continue;
      }
      const candidates = artworks.filter((work) => {
        if (!work.author || !authorIds.includes(work.author) || !dimensions(work.size) || dimensions(work.size) !== dimensions(product.size)) return false;
        const names = [work.title, ...translations.filter((t) => t.artwork_id === work.id).map((t) => t.title)];
        return names.some((name) => name && normalize(name) === normalize(product.title));
      });
      if (candidates.length !== 1 || links.some((existing) => existing.artwork_id === candidates[0]?.id)) {
        candidates.forEach((candidate) => protectedArtworks.add(candidate.id));
        review.push({ product, reason: candidates.length > 1 ? "Niejednoznaczny tytuł i wymiary" : "Brak bezpiecznego dopasowania" });
        continue;
      }
      artworkId = candidates[0].id;
    }
    if (claimed.has(artworkId!) || blocked.has(artworkId!)) {
      const earlier = claimed.get(artworkId!);
      if (earlier) review.push({ product: earlier, reason: "Więcej niż jeden produkt pasuje do dzieła" });
      review.push({ product, reason: "Więcej niż jeden produkt pasuje do dzieła" });
      const index = observations.findIndex((observation) => observation.artwork_id === artworkId);
      if (index >= 0) observations.splice(index, 1);
      claimed.delete(artworkId!);
      blocked.add(artworkId!);
      continue;
    }
    claimed.set(artworkId!, product);
    observations.push({ source_id: link?.id ?? null, artwork_id: artworkId, product_id: product.id, url: product.url,
      ...(link ? { expected_product_id: link.external_product_id, expected_url: link.external_url } : {}),
      status: product.status, price: product.price, currency: product.currency, quantity: product.quantity, raw_data: product.raw_data });
  }
  const safeObservations = observations.filter((item) => !protectedArtworks.has(item.artwork_id as string));
  for (const id of protectedArtworks) {
    const product = claimed.get(id);
    if (product) review.push({ product, reason: "Konflikt innego produktu z tym dziełem" });
  }
  return { observations: safeObservations, review, missing: links.filter((link) => link.sync_enabled && !claimed.has(link.artwork_id) && !blocked.has(link.artwork_id) && !protectedArtworks.has(link.artwork_id)) };
}

export function reconcileCatalog(offer: Product[], archiveProducts: Product[], links: Link[], artworks: Artwork[], authorIds: string[], translations: { artwork_id: string; title: string | null }[]) {
  const conflictIds = new Set<string>();
  const conflictUrls = new Set<string>();
  for (const product of offer) {
    const conflicts = archiveProducts.filter((other) => other.id === product.id || other.url === product.url);
    if (conflicts.length) {
      conflictIds.add(product.id); conflictUrls.add(product.url);
      conflicts.forEach((item) => { conflictIds.add(item.id); conflictUrls.add(item.url); });
    }
  }
  const conflicts = [...offer, ...archiveProducts].filter((item) => conflictIds.has(item.id) || conflictUrls.has(item.url));
  const clean = [...offer, ...archiveProducts].filter((item) => !conflictIds.has(item.id) && !conflictUrls.has(item.url));
  const matched = matchProducts(clean, links, artworks, authorIds, translations);
  const conflictArtworks = new Set(links.filter((link) => conflicts.some((product) =>
    link.external_product_id === product.id || (link.external_url && canonicalUrl(link.external_url) === product.url))).map((link) => link.artwork_id));
  const missing = matched.missing.filter((link) => !conflictArtworks.has(link.artwork_id));
  return {
    observations: [...matched.observations.filter((item) => !conflictArtworks.has(item.artwork_id as string)), ...missing.map((link) => ({
      source_id: link.id, artwork_id: link.artwork_id, status: "reserved",
      expected_product_id: link.external_product_id, expected_url: link.external_url,
    }))],
    review: [...matched.review, ...conflicts.map((product) => ({ product, reason: "Produkt jednocześnie w ofercie i archiwum" }))],
    missing,
  };
}
