import { artist, fetchCatalog, fetchOffer, filterIgnoredProducts, matchProducts, parseArchive, parseCards, reconcileCatalog, type Product } from "./core.ts";

function assert(condition: unknown, message = "Assertion failed"): asserts condition { if (!condition) throw new Error(message); }
function card(id: number, title = `Obraz ${id}`, size = "50×40") {
  return `<div class="shp_item"><div class="shp_title"><a href="https://www.ahg36.com/modern-art-painting/test-${id}/">${title}</a></div><div class="shp_author">${artist}</div><div data-postid="${id}"></div><div class="shp_size">${size}&nbsp;cm</div><div class="shp_price">1 200 zł</div></div>`;
}
function archiveCard(id: number) {
  return `<div id="btn_${id}" class="g_offers_image moreBox"><div class="image_wrap"><a href="https://www.ahg36.com/modern-art-painting/test-${id}/"><img></a><span data-postid="${id}"></span><div class="the_size">50×40 cm</div><div class="status_sold">SOLD</div></div></div>`;
}
function archivePage(cards: string) {
  return `<html><body><h1 class="page_title">${artist}</h1><h3>ARCHIVE PAINTINGS</h3><div id="load_search">${cards}</div></body></html>`;
}

Deno.test("cards preserve source, PLN price and unknown quantity", () => {
  const product = parseCards(card(1))[0];
  assert(product.id === "1" && product.price === 1200 && product.currency === "PLN" && product.quantity === null);
  assert(product.status === "available" && product.raw_data.includes("shp_item"));
});
Deno.test("sold detection", () => {
  assert(parseCards(card(1).replace("1 200 zł", "Sold"))[0].status === "sold");
});
Deno.test("full pagination observes crawl delay", async () => {
  let calls = 0; const waits: number[] = [];
  const first = `<div id="shp_grid">${Array.from({ length: 30 }, (_, i) => card(i + 1)).join("")}</div><button id="shp_more"></button><script>ahg_shop_more</script>`;
  const fetcher = (() => Promise.resolve(++calls === 1 ? new Response(first) : Response.json({ html: card(31), more: false }))) as typeof fetch;
  const products = await fetchOffer(fetcher, (ms) => { waits.push(ms); return Promise.resolve(); });
  assert(products.length === 31 && waits[0] === 10000);
});
Deno.test("incomplete, malformed and failed fetches cannot produce an offer", async () => {
  for (const first of [new Response("blocked"), new Response("", { status: 503 })]) {
    let failed = false;
    try { await fetchOffer((() => Promise.resolve(first)) as typeof fetch, () => Promise.resolve()); } catch { failed = true; }
    assert(failed);
  }
  const first = `<div id="shp_grid">${Array.from({ length: 30 }, (_, i) => card(i + 1)).join("")}</div><button id="shp_more"></button><script>ahg_shop_more</script>`;
  let calls = 0; let failed = false;
  try {
    await fetchOffer((() => Promise.resolve(++calls === 1 ? new Response(first) : Response.json({ html: card(31), more: true }))) as typeof fetch, () => Promise.resolve());
  } catch { failed = true; }
  assert(failed);
});
Deno.test("timeout cannot produce an offer", async () => {
  let failed = false;
  try {
    await fetchOffer((() => Promise.reject(new DOMException("Timeout", "TimeoutError"))) as typeof fetch, () => Promise.resolve());
  } catch { failed = true; }
  assert(failed);
});
Deno.test("ignored products leave matching unless they are already linked", () => {
  const first = parseCards(card(1, "Magpie"))[0];
  const second = parseCards(card(2, "Other"))[0];
  const ignored = [{ external_product_id: second.id, external_url: second.url }];
  assert(JSON.stringify(filterIgnoredProducts([first, second], ignored, []).map((item) => item.id)) === JSON.stringify([first.id]));
  const linked = [{ id: "link", artwork_id: "a", external_product_id: second.id, external_url: second.url, sync_enabled: true }];
  assert(JSON.stringify(filterIgnoredProducts([first, second], ignored, linked).map((item) => item.id)) === JSON.stringify([first.id, second.id]));
});
Deno.test("matching requires unique title, dimensions and author", () => {
  const products = parseCards(card(1, "Magpie"));
  const artworks = [{ id: "a", title: "Magpie", size: "50x40", author: "artist" }, { id: "b", title: "Magpie", size: "50x40", author: "artist" }];
  const ambiguous = matchProducts(products, [], artworks, ["artist"], []);
  assert(ambiguous.observations.length === 0 && ambiguous.review.length === 1);
  const unique = matchProducts(products, [], artworks.slice(0, 1), ["artist"], []);
  assert(unique.observations.length === 1);
  const disabled = matchProducts(products, [{ id: "link", artwork_id: "a", external_product_id: "1", external_url: products[0].url, sync_enabled: false }], artworks, ["artist"], []);
  assert(disabled.observations.length === 0);
});
Deno.test("conflicting products never update the same artwork", () => {
  const first = parseCards(card(1, "Magpie"))[0];
  const second: Product = { ...first, id: "2", url: "https://www.ahg36.com/modern-art-painting/test-2/" };
  const result = matchProducts([first, second], [], [{ id: "a", title: "Magpie", size: "50x40", author: "artist" }], ["artist"], []);
  assert(result.observations.length === 0 && result.review.length === 2);
});
Deno.test("archive requires explicit SOLD and never infers title from a URL", () => {
  const product = parseArchive(archivePage(archiveCard(1)))[0];
  assert(product.id === "1" && product.status === "sold" && product.title_verified === false);
  const result = matchProducts([product], [], [{ id: "a", title: "test", size: "50x40", author: "artist" }], ["artist"], []);
  assert(result.observations.length === 0 && result.review.length === 1);
  for (const invalid of [archivePage(archiveCard(1).replace("SOLD", "available")), archivePage(archiveCard(1)).replace("</html>", ""), archivePage("")]) {
    let failed = false;
    try { parseArchive(invalid); } catch { failed = true; }
    assert(failed);
  }
});
Deno.test("archive marks linked products sold and missing links reserved", () => {
  const product = parseArchive(archivePage(archiveCard(1)))[0];
  const links = [
    { id: "sold-link", artwork_id: "a", external_product_id: "1", external_url: product.url, sync_enabled: true },
    { id: "missing-link", artwork_id: "b", external_product_id: "2", external_url: "https://www.ahg36.com/modern-art-painting/test-2/", sync_enabled: true },
  ];
  const result = reconcileCatalog([], [product], links, [], [], []);
  assert(result.observations.some((item) => item.source_id === "sold-link" && item.status === "sold"));
  assert(result.observations.some((item) => item.source_id === "missing-link" && item.status === "reserved"));
});
Deno.test("contradictory offer and archive do not change linked artwork", () => {
  const offer = parseCards(card(1))[0];
  const archived = parseArchive(archivePage(archiveCard(1)))[0];
  const links = [{ id: "link", artwork_id: "a", external_product_id: "1", external_url: offer.url, sync_enabled: true }];
  const result = reconcileCatalog([offer], [archived], links, [], [], []);
  assert(result.observations.length === 0 && result.missing.length === 0 && result.review.length === 2);
});
Deno.test("archive failure rejects the entire catalog", async () => {
  const first = `<div id="shp_grid">${Array.from({ length: 30 }, (_, i) => card(i + 1)).join("")}</div><button id="shp_more"></button><script>ahg_shop_more</script>`;
  let calls = 0; let failed = false;
  try {
    await fetchCatalog((() => Promise.resolve(++calls === 1 ? new Response(first) : calls === 2 ? Response.json({ html: "", more: false }) : new Response("", { status: 503 }))) as typeof fetch, () => Promise.resolve());
  } catch { failed = true; }
  assert(failed && calls === 3);
});
Deno.test("offer and archive requests respect crawl delay", async () => {
  const first = `<div id="shp_grid">${Array.from({ length: 30 }, (_, i) => card(i + 1)).join("")}</div><button id="shp_more"></button><script>ahg_shop_more</script>`;
  let calls = 0; const waits: number[] = [];
  const fetcher = (() => Promise.resolve(++calls === 1 ? new Response(first) : calls === 2 ? Response.json({ html: "", more: false }) : new Response(archivePage(archiveCard(31))))) as typeof fetch;
  const result = await fetchCatalog(fetcher, (ms) => { waits.push(ms); return Promise.resolve(); });
  assert(result.offer.length === 30 && result.archive.length === 1 && waits.length === 2 && waits.every((value) => value === 10000));
});
Deno.test("a conflicting candidate prevents updates to an already linked artwork", () => {
  const first = parseCards(card(1, "Magpie"))[0];
  const second = parseCards(card(2, "Magpie"))[0];
  const links = [{ id: "link", artwork_id: "a", external_product_id: "1", external_url: first.url, sync_enabled: true }];
  const result = matchProducts([first, second], links, [{ id: "a", title: "Magpie", size: "50x40", author: "artist" }], ["artist"], []);
  assert(result.observations.length === 0 && result.missing.length === 0 && result.review.length === 2);
});
