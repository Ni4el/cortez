type ImagesTransformOutput = {
  output(options: { format?: string; quality?: number }): Promise<{ response(): Response }>;
};

type ImagesBinding = {
  input(body: BodyInit | ReadableStream | null): {
    transform(options: { width?: number }): ImagesTransformOutput;
  };
};

const widths = new Set([256, 384, 512, 750, 1080]);
const cacheControl = "public, max-age=31536000, immutable";

async function getImagesBinding(): Promise<ImagesBinding | null> {
  try {
    // Cloudflare Workers provides bindings through the cloudflare:workers module.
    // In the Node.js dev server this module does not exist, so the route falls back
    // to serving the original image.
    const specifier = "cloudflare:workers";
    const mod = await import(/* webpackIgnore: true */ /* @vite-ignore */ specifier) as { env?: { IMAGES?: ImagesBinding } };
    return mod.env?.IMAGES ?? null;
  } catch {
    return null;
  }
}

function resolvePublicStorageUrl(rawUrl: string | null): string | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl || !supabaseUrl) return null;
  try {
    const source = new URL(rawUrl);
    const supabase = new URL(supabaseUrl);
    if (source.protocol !== "https:" || source.hostname !== supabase.hostname) return null;
    if (!source.pathname.startsWith("/storage/v1/object/public/")) return null;
    return source.toString();
  } catch {
    return null;
  }
}

function negotiatedFormat(request: Request) {
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("image/avif")) return "image/avif";
  if (accept.includes("image/webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sourceUrl = resolvePublicStorageUrl(url.searchParams.get("url"));
  const width = Number(url.searchParams.get("w"));
  if (!sourceUrl || !widths.has(width)) {
    return new Response("Invalid image request.", { status: 400 });
  }

  let source: Response;
  try {
    source = await fetch(sourceUrl, {
      headers: { Accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
      cf: { cacheEverything: true, cacheTtl: 86400 },
    } as RequestInit & { cf: { cacheEverything: boolean; cacheTtl: number } });
  } catch {
    return new Response("Image source unavailable.", { status: 502 });
  }
  if (!source.ok || !source.body) {
    return new Response("Image source unavailable.", { status: source.status || 502 });
  }

  const contentType = source.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) {
    return new Response("Unsupported image source.", { status: 415 });
  }

  const images = await getImagesBinding();
  if (images) {
    try {
      const format = negotiatedFormat(request);
      const transformSource = source.clone();
      const result = await images.input(transformSource.body)
        .transform({ width })
        .output({ format, quality: format === "image/avif" ? 55 : 72 });
      const transformed = result.response();
      if (transformed.ok && transformed.body) {
        return new Response(transformed.body, {
          status: 200,
          headers: {
            "Content-Type": transformed.headers.get("content-type") ?? format,
            "Cache-Control": cacheControl,
            "Vary": "Accept",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    } catch (error) {
      console.error("[storage-image] transform failed:", error);
    }
  }

  return new Response(source.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      "Vary": "Accept",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
