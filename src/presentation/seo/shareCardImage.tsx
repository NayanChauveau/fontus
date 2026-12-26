import { ImageResponse } from "next/og";
import { findCityBySlug } from "@/application/cities/largestCities";
import { isNetworkCode, normalizeNetworkCode } from "@/application/networkCode";
import { cityShareCardCopy, SHARE_CARD_SIZE, ShareCard } from "./shareCard";

// The image URL changes with the card (SHARE_CARD_VERSION): a week in the visitor's and the
// crawlers' caches, then one more day served stale while they fetch it again.
const CACHE_CONTROL = "public, max-age=604800, stale-while-revalidate=86400";

// A card is a 1200x630 PNG of a few tens of KB: 256 of them stay under about 15 MB.
const MAX_ENTRIES = 256;

/**
 * The city and network share cards. Drawing one costs CPU, so only a page that exists gets a
 * card (one of the 50 cities, a 9-digit network code; anything else is a 404 without drawing),
 * and each card is drawn once and kept in memory, the least recently used dropped first.
 */
export function createShareCardImages(maxEntries: number = MAX_ENTRIES) {
  const cards = new Map<string, Promise<ArrayBuffer>>();

  function draw(key: string, slug: string, code?: string): Promise<ArrayBuffer> {
    const cached = cards.get(key);
    if (cached) {
      cards.delete(key);
      cards.set(key, cached);
      return cached;
    }
    const png = new ImageResponse(
      <ShareCard {...cityShareCardCopy(slug, code)} />,
      SHARE_CARD_SIZE,
    ).arrayBuffer();
    png.catch(() => cards.delete(key));
    cards.set(key, png);
    for (const oldest of cards.keys()) {
      if (cards.size <= maxEntries) {
        break;
      }
      cards.delete(oldest);
    }
    return png;
  }

  return {
    async render(slug: string, udi?: string): Promise<Response> {
      const city = findCityBySlug(slug);
      const code = udi === undefined ? undefined : normalizeNetworkCode(udi);
      if (!city || (code !== undefined && !isNetworkCode(code))) {
        return new Response("Not Found", { status: 404 });
      }
      const key = code === undefined ? city.slug : `${city.slug}/${code}`;
      const png = await draw(key, city.slug, code);
      return new Response(png, {
        headers: { "Content-Type": "image/png", "Cache-Control": CACHE_CONTROL },
      });
    },
  };
}

export const shareCardImages = createShareCardImages();
