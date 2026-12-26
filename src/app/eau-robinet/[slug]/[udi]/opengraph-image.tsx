import { fr } from "@/presentation/i18n/fr";
import { SHARE_CARD_SIZE } from "@/presentation/seo/shareCard";
import { shareCardImages } from "@/presentation/seo/shareCardImage";

// share card v2 (see SHARE_CARD_VERSION): changing this line changes the image URL.
export const alt = fr.pages.city.shareImageAlt;
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

// 404 unless the city is known and the code has 9 digits, and each card drawn once
// (shareCardImage.tsx).
export default async function NetworkOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string; udi: string }>;
}) {
  const { slug, udi } = await params;
  return shareCardImages.render(slug, udi);
}
