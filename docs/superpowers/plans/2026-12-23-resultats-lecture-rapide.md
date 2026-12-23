# Résultats en lecture rapide : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer le bloc « Dernières analyses » par un verdict ARS, un résumé par famille (7 lignes dépliables, rouge dès qu'une norme est dépassée) et des dépliants pour le détail.

**Architecture :** une fonction pure `buildFamilySummaries` calcule, à partir des cartes et historiques déjà construits, le statut et l'ordre de chaque famille. `mapNetworkWaterQualityDto` l'expose dans `familySummaries`. `NetworkAnalysesResults` affiche le verdict, le bandeau d'alerte et une ligne `<details>` par famille, et réutilise `MeasurementTable`, `HistorySparkline` et `SourcesList` dans les dépliants.

**Tech Stack :** Next.js 16.4, React 19, Tailwind 4, Vitest et Testing Library.

**Spec :** `docs/superpowers/specs/2026-12-23-resultats-lecture-rapide-design.md` (maquette : `docs/superpowers/mockups/2026-12-23-resultats-lecture-rapide.html`).

## Global Constraints

- Normes prises en compte pour le rouge : `fr`, `eu`, `ch`, `us`, `who`. `strict` est ignorée.
- Ordre des normes dans la pastille : FR, UE, CH, US, OMS (libellés `compareFr`, `compareEu`, `compareCh`, `compareUs`, `compareWho`).
- Ordre des lignes : FR dépassée → autre norme dépassée → reste, puis `CARD_ORDER` à l'intérieur de chaque groupe.
- Mini-courbe sous la ligne seulement si la famille est rouge et qu'au moins 3 valeurs numériques existent. Sinon, une ligne « pas assez de mesures ».
- Dépliants `<details>`/`<summary>` natifs, repliés par défaut. Pas de nouveau script inline (CSP à nonce).
- Tout libellé passe par `fr.ts` et `en.ts`. Les couleurs restent celles d'aujourd'hui (zinc/emerald/red/amber), en mode clair et sombre.
- Aucune information affichée aujourd'hui ne disparaît : elle reste accessible dans un dépliant.

## Review Focus

- Famille qui contient une mesure « non analysé » ou « pas d'analyse récente » (`emptyKind`) : elle ne doit pas passer au vert ni au rouge à cause d'elle. Test : famille avec une seule mesure `emptyKind`, attendu `no_threshold`.
- Comparaisons `null` (OMS souvent `null`) : elles sont ignorées sans planter. Test : `who: null` partout.
- `comparisonFailed` : toutes les familles sont en « comparaison indisponible », sans rouge ni bandeau d'alerte. Test dédié.
- Historique dont le `canonicalId` n'est dans aucune carte (par exemple `lead` sans mesure récente) : il est rattaché via `cardIdFor`, sinon ignoré. Test : historique `lead` avec une carte plomb vide.
- Changement de langue : les libellés des pastilles et du bandeau sont recalculés en anglais. Le test existant « remaps copy on locale switch » reste vert.

---

### Task 1 : `buildFamilySummaries`

**Files :**
- Create : `src/presentation/mappers/buildFamilySummaries.ts`, `src/presentation/mappers/buildFamilySummaries.test.ts`
- Modify : `src/presentation/view-models/NetworkAnalysesViewModel.ts`, `src/presentation/i18n/fr.ts`, `src/presentation/i18n/en.ts`

**Interfaces :**
- Produces :
  ```ts
  export type NormId = "fr" | "eu" | "ch" | "us" | "who";
  export type FamilyStatus = "exceedance" | "compliant" | "inconclusive" | "no_threshold" | "empty" | "unavailable";
  export type FamilySummaryViewModel = {
    id: PriorityCardId; title: string; status: FamilyStatus;
    exceededNorms: NormId[]; statusLabel: string;
    heroLabel: string | null; heroDateLabel: string | null;
    measurements: NetworkMeasurementViewModel[];
    histories: ParameterHistoryViewModel[];
  };
  export function buildFamilySummaries(input: {
    cards: PriorityCardViewModel[]; histories: ParameterHistoryViewModel[];
    comparisonFailed: boolean;
  }, messages?: Messages): FamilySummaryViewModel[];
  export function alertSummaryLabel(families: FamilySummaryViewModel[], messages?: Messages): string | null;
  ```
  Champ optionnel ajouté à `NetworkMeasurementViewModel` : `sampledAtShortLabel?: string`.
- Nouveaux libellés `analyses.*` : `familyExceeds` (« dépasse {{norms}} » / « exceeds {{norms}} »), `familyInconclusive` (« non concluant » / « inconclusive »), `familyUnavailable` (« comparaison indisponible » / « comparison unavailable »), `alertSummaryOne`, `alertSummaryMany` (avec `{{count}}` et `{{list}}`), `familiesTitle`, `familyNotEnoughPoints` (« pas assez de mesures pour une courbe ({{count}} mesures) »), `notesTitle` (« Notes et méthode »), `moreTitle` (« Sources et notes de méthode »).

- [ ] Tests : `exceedance` quand `ch` est en `exceedance` sur une mesure non principale, avec la pastille « dépasse CH » ; « dépasse FR, US » dans l'ordre FR→OMS ; `strict` en dépassement seul donne `compliant` ; `below_loq` ou `not_comparable` seuls donnent `inconclusive` ; carte vide donne `empty` et « Pas d'analyse récente » ; `comparisonFailed` donne `unavailable` partout ; ordre PFAS(FR) < Nitrates(CH) < reste ; historiques rattachés par `canonicalId` (`nitrates` → nitrates, `pfas20` → pfas, `lead` → lead même quand la carte est vide) ; `heroLabel` vaut « Somme PFAS-20 · 0,12 µg/L » quand le libellé diffère du titre, et seulement la valeur sinon ; `alertSummaryLabel` renvoie `null`, la phrase singulier, la phrase pluriel « 2 familles … : PFAS (FR, UE) · Nitrates (CH) ».
- [ ] Lancer `npx vitest run src/presentation/mappers/buildFamilySummaries.test.ts` : FAIL.
- [ ] Implémenter.
- [ ] Relancer : PASS.

### Task 2 : brancher dans le view-model

**Files :** Modify `src/presentation/mappers/mapNetworkWaterQualityDto.ts` (+ son test)

- [ ] Test : le view-model contient `familySummaries` (7 entrées) et `alertSummaryLabel`, et `sampledAtShortLabel` vaut « 18 juin 2026 » pour `2026-06-18T11:40Z` en fr-FR.
- [ ] Ajouter `familySummaries: FamilySummaryViewModel[]` et `alertSummaryLabel: string | null` à `NetworkAnalysesViewModel`. Les calculer après `priorityCards`. `sampledAtShortLabel` utilise `dateStyle: "medium"` et `timeZone: "Europe/Paris"`.
- [ ] Lancer `npx vitest run src/presentation` : PASS.

### Task 3 : nouvel affichage

**Files :** Modify `src/components/NetworkAnalysesResults.tsx` et `src/components/NetworkAnalyses.test.tsx`

Structure :
- `VerdictBanner` : le kicker, la conclusion, une pastille de ton, la date et la source, puis un `<details>` « Notes et méthode » (limites bact/pc, `officialNote`, `perParameterDateNote`, `cardsCampaignNote`).
- `compareFailed` si besoin, puis `alertSummaryLabel` dans un bandeau rouge (`role="status"`).
- `familiesTitle`, puis une `FamilyRow` (`<details>`) par famille. Le `summary` contient le titre, `heroLabel`, la pastille et `heroDateLabel`. Si la famille est rouge : une mini-courbe du premier historique ayant au moins 3 valeurs, sinon `familyNotEnoughPoints`. Corps : `MeasurementTable` sans titre sur `measurements` (sauf si `comparisonFailed`), puis l'historique complet existant.
- `<details>` « Toutes les analyses » (le tableau `exhaustiveMeasurements`, masqué si `comparisonFailed`).
- `<details>` `moreTitle` : les notes (`reconstructedSumNote`, `noThresholdNote`, `whoNote`, `strictNote`, `disclaimer`), puis `SourcesList`.
- Retirer `PriorityCard` et la section « Comparaison par substance ». `HistorySection` est réécrit en `FamilyHistory`.

- [ ] Mettre à jour les tests : le premier test vérifie la pastille « dépasse » de la famille concernée, le bandeau d'alerte, que « Points de vigilance » et « Comparaison par substance » ont disparu, et qu'un `<details>` est fermé par défaut (`open === false`). Le test `comparisonFailed` vérifie « comparaison indisponible ».
- [ ] Lancer `npx vitest run src/components` : PASS.

### Task 4 : nettoyage et vérification

- [ ] Retirer les champs et libellés devenus inutiles (`priorityMeasurements` s'il n'est plus lu, `cardsTitle`, `comparisonTitle`…) : `npm run knip` sans nouvelle alerte.
- [ ] `npm run type-check`, `npm run lint` et `npm test` doivent passer.
- [ ] Contrôle visuel avec `npm run dev` sur `/eau-robinet/rennes/035004230` : mode clair et sombre, 375 px et 1280 px.
- [ ] Commit (après accord de Nayan).
