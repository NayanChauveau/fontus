import { findCityBySlug } from "@/application/cities/largestCities";
import { isNetworkCode, normalizeNetworkCode } from "@/application/networkCode";
import { fillTemplate } from "@/presentation/i18n/fillTemplate";
import { fr } from "@/presentation/i18n/fr";
import { SITE_NAME } from "@/presentation/site";

// Share images are cached and fetched by crawlers without the visitor's language: French.
const messages = fr;

export const SHARE_CARD_SIZE = { width: 1200, height: 630 };

// The site's share card: brand, title, optional subtitle, on the theme blue. No colour that
// reads as a verdict (red, amber, green), no ranking: the card only names the page.
export function ShareCard({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: "#0369a1",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", fontSize: 28, opacity: 0.85 }}>{SITE_NAME}</div>
      <div
        style={{
          display: "flex",
          marginTop: 16,
          fontSize: 56,
          fontWeight: 600,
          lineHeight: 1.15,
          maxWidth: 900,
        }}
      >
        {title}
      </div>
      {subtitle && (
        <div style={{ display: "flex", marginTop: 24, fontSize: 30, opacity: 0.85 }}>
          {subtitle}
        </div>
      )}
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
