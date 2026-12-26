import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { findCityBySlug } from "@/application/cities/largestCities";
import { SearchResults } from "@/components/SearchResults";
import { readCachedNetworks } from "@/composition/readCachedNetworks";
import { cityPageCopy } from "@/presentation/cities/cityPageCopy";
import { requestMessages } from "@/presentation/i18n/requestLocale";

export default async function CityResultsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const city = findCityBySlug(slug);
  if (!city) {
    notFound();
  }

  const [messages, initialNetworks] = await Promise.all([
    requestMessages(),
    // Rendered with the page when the cache has them: no late list pushing the guide down.
    readCachedNetworks(city.insee),
  ]);
  const copy = cityPageCopy(messages, city);

  return (
    <>
      {children}
      <SearchResults
        title={copy.title}
        description={copy.description}
        messages={messages}
        communeName={city.name}
        initialNetworks={initialNetworks}
      />
    </>
  );
}
