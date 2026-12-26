import { ImageResponse } from "next/og";
import { fr } from "@/presentation/i18n/fr";
import { cityShareCardCopy, SHARE_CARD_SIZE, ShareCard } from "@/presentation/seo/shareCard";

export const alt = fr.pages.city.shareImageAlt;
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function CityOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return new ImageResponse(<ShareCard {...cityShareCardCopy(slug)} />, size);
}
