import { findCityBySlug } from "@/application/cities/largestCities";
import { isNetworkCode, normalizeNetworkCode } from "@/application/networkCode";
import { fillTemplate } from "@/presentation/i18n/fillTemplate";
import { fr } from "@/presentation/i18n/fr";
import { SITE_NAME } from "@/presentation/site";

// Share images are cached and fetched by crawlers without the visitor's language: French.
const messages = fr;

// Raise with every visible change of the card, and update the "share card vN" line of each image
// route: Next.js hashes the route's own source into the og:image URL, so this is what makes
// LinkedIn, Bluesky and browsers fetch the new image instead of their cached copy.
export const SHARE_CARD_VERSION = 2;

export const SHARE_CARD_SIZE = { width: 1200, height: 630 };

const BLUE = "#0369a1";
const INK = "#0c4a6e";
const SKY = "#e0f2fe";
const PALE = "#bae6fd";

// Decorative bar lengths: the preview illustrates the product, it shows no measured value.
const BAR_WIDTHS = [62, 38, 50, 28];

// The site's share card: brand, title and optional subtitle on the left, a preview of the
// product on the right (the families Fontus reads and the five standards it compares with).
// It must stay legible as LinkedIn's small thumbnail. No colour that reads as a verdict (red,
// amber, green), no figure and no ranking: the card only names the page and shows the tool.
export function ShareCard({ title, subtitle }: { title: string; subtitle?: string }) {
  const preview = messages.pages.city;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 72px",
        background: SKY,
        color: INK,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <svg width="56" height="56" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="7" fill={BLUE} />
            <path
              fill="#ffffff"
              d="M16 6c.15 0 6.1 8.2 6.1 12.8a6.1 6.1 0 1 1-12.2 0C9.9 14.2 15.85 6 16 6z"
            />
          </svg>
          <div style={{ display: "flex", marginLeft: 16, fontSize: 40, fontWeight: 600 }}>
            {SITE_NAME}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 32,
            fontSize: 52,
            fontWeight: 600,
            lineHeight: 1.15,
          }}
        >
          {title}
        </div>
        {subtitle && (
          <div style={{ display: "flex", marginTop: 20, fontSize: 28, color: BLUE }}>{subtitle}</div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: 460,
          padding: "36px 40px",
          borderRadius: 24,
          background: "#ffffff",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, fontWeight: 600 }}>
          {preview.sharePreviewTitle}
        </div>
        {preview.sharePreviewFamilies.map((family, index) => (
          <div
            key={family}
            style={{ display: "flex", alignItems: "center", marginTop: 24, fontSize: 26 }}
          >
            <div style={{ display: "flex", width: 160, flexShrink: 0 }}>{family}</div>
            <div
              style={{
                display: "flex",
                width: 220,
                height: 14,
                borderRadius: 7,
                background: PALE,
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: `${BAR_WIDTHS[index % BAR_WIDTHS.length]}%`,
                  height: 14,
                  borderRadius: 7,
                  background: BLUE,
                }}
              />
            </div>
          </div>
        ))}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 32, fontSize: 22, color: BLUE }}>
          <div style={{ display: "flex" }}>{preview.sharePreviewNorms}</div>
          <div style={{ display: "flex", marginTop: 4, fontWeight: 600 }}>
            {preview.sharePreviewNormsList}
          </div>
        </div>
      </div>
    </div>
  );
}

export function cityShareCardCopy(
  slug: string,
  udi?: string,
): { title: string; subtitle?: string } {
  const city = findCityBySlug(slug);
  if (!city) {
    return { title: messages.home.metaTitle };
  }
  const code = udi === undefined ? null : normalizeNetworkCode(udi);
  return {
    title: fillTemplate(messages.pages.city.shareImageTitle, { name: city.name }),
    subtitle:
      code && isNetworkCode(code)
        ? fillTemplate(messages.pages.city.shareImageNetwork, { code })
        : messages.pages.city.shareImageSubtitle,
  };
}
