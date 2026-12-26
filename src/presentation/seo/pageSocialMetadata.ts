import type { Metadata } from "next";
import type { Locale } from "@/presentation/i18n/messages";
import { SITE_NAME } from "@/presentation/site";

export function pageSocialMetadata(input: {
  title: string;
  description: string;
  path: string;
  locale: Locale;
  // "summary_large_image" for pages with their own 1200x630 share image (the city pages).
  card?: "summary" | "summary_large_image";
}): Pick<Metadata, "openGraph" | "twitter"> {
  return {
    openGraph: {
      type: "website",
      locale: input.locale === "en" ? "en_GB" : "fr_FR",
      url: input.path,
      siteName: SITE_NAME,
      title: input.title,
      description: input.description,
    },
    twitter: {
      card: input.card ?? "summary",
      title: input.title,
      description: input.description,
    },
  };
}
