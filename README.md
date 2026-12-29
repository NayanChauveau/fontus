# Fontus

Site de comparaison de la qualité de l’eau du robinet (`fontus.fr`). Scaffold Next.js + hexa + Postgres local (Docker Compose). Le dépôt git s’appelle encore `eau-robinet`.

## Prérequis

- Node 22+
- pnpm (`packageManager` dans `package.json`)
- Docker (un seul conteneur Postgres 18, `docker-compose.yml`, sur `127.0.0.1:5437` : les ports 5433 à 5436 servent aux autres sites)

## Démarrer

```bash
cp .env.example .env.local
pnpm db:start     # Postgres local (docker compose up -d --wait postgres)
pnpm db:migrate   # applique migrations/*.sql (idempotentes), à relancer après chaque nouvelle migration
pnpm dev
# pnpm db:stop pour arrêter la base ; les données restent dans le volume fontus_pgdata18
```

App sur **http://localhost:3100** (pas 3000).

- `/` : adresse → commune / INSEE → réseaux UDI → bandeau ARS, cartes, historique, comparaison FR/UE/CH/US, toutes les analyses + provenance
- `/api/addresses/suggest?q=` : suggestions
- `/api/addresses/resolve` : confirmation d’une suggestion
- `/api/networks?citycode=` : UDI de la commune (cache 7 jours)
- `/api/udi/:code/quality` : dernier prélèvement, comparaison FR/UE/CH/US + stricte, et historique nitrates / PFAS-20 / plomb (min / médiane / max, tendance)
- `/api/health` : `{ status, postgres, schema, detail, checkedAt }`

Socle de sécurité commun aux sites (déploiement, conteneur, CSP, journaux) : `docs/security-baseline.md` du dépôt `infra-traefik`.

## Quality gate

```bash
pnpm type-check && pnpm lint && pnpm test
```

Tests navigateur sur le build de production (Chromium de Playwright, `pnpm exec playwright install chromium` une fois) :

- `pnpm test:e2e` : CSP, pages et parcours (`tests/e2e/csp.spec.ts`).
- `pnpm test:performance` : budget de performance Lighthouse (`lighthouse`, version exacte dans `package.json`) de `/`, `/eau-robinet/paris` et `/faq`, émulation mobile par défaut, médiane de 3 mesures par page (environ 1 min après le build). Budget (`tests/performance/budget.ts`) : performance ≥ 90, accessibilité et bonnes pratiques ≥ 95, SEO ≥ 90, LCP ≤ 2,5 s, CLS ≤ 0,1, poids ≤ 1 500 ko. Les appels de données sont servis par les fixtures enregistrées (`tests/e2e/fixtures`), comme pour la CSP. Une page hors budget fait échouer la commande et le job CI `performance` ; la table des médianes s’affiche dans le terminal et dans le résumé du job. La page ville a des plafonds d’exception motivés (règle P10a : liste des réseaux chargée après hydratation, CLS 0,217) à retirer une fois corrigée. `PERFORMANCE_RUNS=1` accélère une mesure exploratoire.

Quand Hub’Eau dépasse 20 000 lignes même sur 6 mois, on lit un extrait DIS local (`DIS_IMPORT_DIR` : fichiers `UDI_COM`, `PLV`, `RESULT` dézippés depuis [data.gouv](https://www.data.gouv.fr/datasets/resultats-du-controle-sanitaire-de-leau-distribuee-commune-par-commune)) et on écrit le même cache Postgres.

Architecture : [`docs/architecture.md`](docs/architecture.md).

En production : voir [`deploy/README.md`](deploy/README.md) (Traefik + Compose, même recette que jojo_portfolio). Le job `migrate` de chaque release (image ops) applique `migrations/` avant le nouveau conteneur `web`, qui ne migre jamais au démarrage. SSL Postgres sauf loopback / nom Docker (`postgres`) ; `DATABASE_SSL=0` dans Compose.

Les erreurs passent par `ObservabilityPort` (stderr JSON en prod, Sentry si `SENTRY_DSN`). Les logs de conteneurs peuvent aller à Datadog si l’agent du VPS tourne.

## Licence

Code : [GNU AGPL v3.0 ou ultérieure](LICENSE) (`AGPL-3.0-or-later`). Copyright (C) 2026 Nayan Chauveau, voir [`NOTICE`](NOTICE). Une version modifiée mise en ligne pour d’autres doit publier son code source sous la même licence.

Données : les résultats du contrôle sanitaire de l’eau (SISE-Eaux, ministère chargé de la Santé) ne sont pas couverts par l’AGPL. Ils sont publiés sur [data.gouv.fr](https://www.data.gouv.fr/datasets/resultats-du-controle-sanitaire-de-leau-distribuee-commune-par-commune) et servis par l’[API Hub’Eau « Qualité de l’eau potable »](https://hubeau.eaufrance.fr/page/api-qualite-eau-potable) sous [Licence Ouverte / Open Licence 2.0 (Etalab)](https://www.etalab.gouv.fr/licence-ouverte-open-licence), qui demande de citer la source ([conditions générales Hub’Eau](https://hubeau.eaufrance.fr/page/conditions-generales), § 5.1.3).
