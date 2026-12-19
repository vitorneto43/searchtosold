import { getProperty } from "@/lib/properties";
import { USER_AGENT } from "@/lib/crawler";

/**
 * Shows a crawled listing's photo through our own address, so it always loads:
 * no mixed http/https blocking and no hotlink protection. Only photos of stored listings are served,
 * and the CDN keeps each one for a week.
 */
const PRIVATE_HOST = /^(localhost|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|\[?f[cd])/i;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; i: string }> }) {
  const { id, i } = await params;
  const p = await getProperty(id);
  const src = p?.images[Number(i) || 0];
  if (!p || !src) return new Response("Not found", { status: 404 });
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!/^https?:$/.test(url.protocol) || (PRIVATE_HOST.test(url.hostname) && process.env.NODE_ENV === "production" && !process.env.ALLOW_PRIVATE_IMAGES)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/avif,image/webp,image/*,*/*;q=0.5", ...(p.url ? { Referer: p.url } : {}) },
      signal: AbortSignal.timeout(12_000),
      redirect: "follow",
    });
    const type = res.headers.get("content-type") ?? "";
    const size = Number(res.headers.get("content-length") ?? 0);
    if (!res.ok || !type.startsWith("image/") || size > 10_000_000) return new Response("Not found", { status: 404 });
    return new Response(res.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
      },
    });
  } catch {
    return new Response("Not found", { status: 502 });
  }
}
