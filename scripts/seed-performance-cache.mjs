// Fills the network cache with the recorded Paris fixture (tests/e2e/fixtures/networks-paris.json)
// before `pnpm test:performance`, so the measured city page is rendered with its network list
// by the server, as in production once the cache is warm. Needs DATABASE_URL and the migrations
// applied (scripts/run-migrations.mjs). Writes the same rows as the app's cache adapter
// (src/modules/network/infrastructure/cache/createDrizzleNetworkCache.ts), for the current year.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const FIXTURE = new URL("../tests/e2e/fixtures/networks-paris.json", import.meta.url);

/** The fixture's networks as the raw commune–network links the cache stores. */
export function linksFromFixture(fixture, year) {
  return fixture.networks.map((network) => ({
    citycode: fixture.citycode,
    city: fixture.city,
    networkCode: network.code,
    networkName: network.name,
    // The app splits neighborhoods on commas (src/modules/network/domain/groupUdiLinks.ts).
    neighborhood: network.neighborhoods.length ? network.neighborhoods.join(", ") : null,
    year,
    supplyStartedOn: null,
  }));
}

export async function seed(url, now = new Date()) {
  const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
  const year = now.getUTCFullYear();
  const links = linksFromFixture(fixture, year);
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      await tx`insert into communes (insee, name) values (${fixture.citycode}, ${fixture.city})
        on conflict (insee) do update set name = excluded.name`;
      for (const link of links) {
        await tx`insert into udis (code, name) values (${link.networkCode}, ${link.networkName})
          on conflict (code) do update set name = excluded.name`;
      }
      await tx`delete from udi_commune_years
        where commune_insee = ${fixture.citycode} and year = ${year}`;
      for (const link of links) {
        await tx`insert into udi_commune_years
          (commune_insee, udi_code, year, neighborhood, supply_started_on)
          values (${fixture.citycode}, ${link.networkCode}, ${year}, ${link.neighborhood}, null)`;
      }
      await tx`insert into sync_jobs (scope, fetched_at, window_from, status)
        values (${`commune:${fixture.citycode}:${year}`}, ${now}, null, 'ok')
        on conflict (scope) do update set fetched_at = excluded.fetched_at, status = 'ok'`;
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
  return links.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error(
      "DATABASE_URL est requis : `pnpm test:performance` mesure la page ville rendue avec le cache " +
        "Postgres (en local : `pnpm db:start`, `pnpm db:migrate`, puis DATABASE_URL de `.env.example`).",
    );
    process.exit(1);
  }
  const count = await seed(url);
  console.log(`Cache réseaux : Paris, ${String(count)} réseaux (fixture e2e).`);
}
