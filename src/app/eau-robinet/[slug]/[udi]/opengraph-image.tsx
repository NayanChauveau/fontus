import { ImageResponse } from "next/og";
import { fr } from "@/presentation/i18n/fr";
import { cityShareCardCopy, SHARE_CARD_SIZE, ShareCard } from "@/presentation/seo/shareCard";

// share card v2 (see SHARE_CARD_VERSION): changing this line changes the image URL.
export const alt = fr.pages.city.shareImageAlt;
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function NetworkOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string; udi: string }>;
}) {
  const { slug, udi } = await params;
  return new ImageResponse(<ShareCard {...cityShareCardCopy(slug, udi)} />, size);
}
