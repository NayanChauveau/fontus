import { ImageResponse } from "next/og";
import { fr } from "@/presentation/i18n/fr";
import { SHARE_CARD_SIZE, ShareCard } from "@/presentation/seo/shareCard";

// share card v2 (see SHARE_CARD_VERSION): changing this line changes the image URL.
export const alt = "Fontus — qualité de l’eau du robinet en France";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(<ShareCard title={fr.home.metaTitle} />, size);
}
