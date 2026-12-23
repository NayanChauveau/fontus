# Résultats d'un réseau : lecture rapide

Date : 2026-12-23. Branche : `feat/resultats-lecture-rapide`.

## Intention

Aujourd'hui, le bloc « Dernières analyses » d'une page réseau (`/eau-robinet/<ville>/<udi>`) empile un bandeau ARS de 6 notes, 7 grandes cartes (la carte PFAS liste ses 20 substances), un historique toujours ouvert et deux tableaux à 6 normes. Un visiteur doit défiler longtemps avant de savoir si quelque chose cloche.

Objectif : tout l'essentiel en un coup d'œil (un verdict puis une ligne par famille), l'historique mis en avant seulement là où une norme est dépassée, et le détail derrière un dépliant pour qui veut creuser.

## Décisions de Nayan

- **Rouge** dès qu'**une des normes** est dépassée, pour n'importe quelle mesure de la famille.
- **En haut, sans rien ouvrir** : le verdict, puis 7 lignes (PFAS, nitrates, pesticides, plomb, arsenic, microbiologie, calcaire).
- **Détail** : chaque ligne se déplie sur place. Le grand tableau « Toutes les analyses » va dans un dernier dépliant.
- **Périmètre** : seulement le bloc résultats. La recherche d'adresse, le bloc réseau, l'en-tête et le pied de page ne changent pas.
- **Approche** : un nouveau résumé par famille (fonction pure, testée) et des dépliants HTML natifs.

## Ce qu'on voit

```
┌ Conclusion ARS ─────────────────────────────── ● conforme ┐
│ Eau conforme aux limites de qualité (prélèvement 29/10/2026) │
│ [i] notes et source                                        │  ← notes repliées
└────────────────────────────────────────────────────────────┘

 PFAS            0,0085 µg/L   ● dépasse US        20/10  ▸
   ╰─ mini-courbe de l'historique (seulement si rouge et historique dispo)
 Nitrates        11,0 mg/L     ● conforme          29/10  ▸
 Pesticides      <0,02 µg/L    ● conforme          20/10  ▸
 Plomb           <1 µg/L       ● conforme          20/10  ▸
 Arsenic         <0,20 µg/L    ● conforme          20/10  ▸
 Microbiologie   0 n/100mL     ● conforme          29/10  ▸
 Calcaire        —             ○ pas d'analyse récente    ▸

 ▸ Toutes les analyses (tableau complet, 6 normes)
 ▸ Sources et notes de méthode
```

Une ligne dépliée (▾) montre : les substances de la famille, avec leur valeur, leur date et la comparaison aux normes (format liste sur mobile, tableau sur ordinateur, avec les composants existants), puis l'historique de la famille quand il existe (statistiques, tendance, courbe, points).

Sur mobile, chaque ligne tient sur deux lignes : le nom et la pastille en haut, la valeur et la date dessous.

## Règles du statut d'une famille

Pour chaque mesure de la famille, on regarde les comparaisons `fr`, `eu`, `ch`, `us` et `who`. `strict` est ignorée : c'est la plus basse de FR, UE, CH et US, donc redondante.

| Statut | Quand | Pastille |
|---|---|---|
| `exceedance` | au moins une comparaison en `exceedance` | rouge, « dépasse FR » ou « dépasse US, CH » (normes dépassées, FR en premier) |
| `compliant` | aucune en dépassement, au moins une `compliant` | verte, « conforme » |
| `inconclusive` | aucune en dépassement ni conforme, au moins une autre (LQ > seuil, non comparable) | grise, « non concluant » |
| `no_threshold` | aucune comparaison | grise, « pas de seuil » |
| `empty` | la famille n'a pas de mesure | grise, « pas d'analyse récente » |

Quand la comparaison n'est pas disponible (`comparisonFailed`), toutes les familles sont en gris « comparaison indisponible » et le message existant reste affiché.

**Valeur affichée** : la mesure principale de la famille. C'est la première de `PriorityCardViewModel.measurements`, déjà triée par `buildPriorityCards`. Pour une famille rouge, on affiche plutôt la mesure qui dépasse : d'abord une qui dépasse la limite française, sinon la première qui dépasse une autre norme. Sinon, une ligne « dépasse US » afficherait une autre substance « <LQ » et tromperait le lecteur. La date affichée est celle de la mesure retenue.

**Historique de la famille** : les `parameterHistories` dont le `canonicalId` appartient à la famille (via `cardIdFor`). La mini-courbe s'affiche sous la ligne seulement si la famille est rouge. S'il y a moins de 3 mesures, une ligne « pas assez de mesures pour une courbe (N mesures) » la remplace. L'historique complet reste toujours disponible dans le dépliant.

**Plusieurs familles en rouge** : chaque famille en dépassement a sa propre ligne rouge, avec sa pastille et sa mini-courbe. Au-dessus des lignes, un bandeau de résumé : « 2 familles dépassent au moins une norme : PFAS (FR, UE) · Nitrates (CH) ». Le bandeau n'apparaît que s'il y a au moins une famille rouge.

**Ordre des lignes** : d'abord les familles qui dépassent la limite française, puis celles qui ne dépassent qu'une norme étrangère ou l'OMS, puis les autres. À l'intérieur de chaque groupe, on garde l'ordre actuel (`CARD_ORDER`).

**Bandeau ARS** : rouge quand la conclusion ARS est non conforme (`bannerTone === "alert"`), comme aujourd'hui. Il reste indépendant des pastilles : il peut être vert alors qu'une famille est rouge (norme étrangère, autre campagne).

## Construction

- `src/presentation/mappers/buildFamilySummaries.ts` (+ test) : à partir de `priorityCards`, `parameterHistories` et `comparisonFailed`, produit `FamilySummaryViewModel[]` (id, titre, statut, normes dépassées, libellé de pastille, valeur, date, mesures, historiques). Fonction pure, sans React.
- Appelé dans le mapper qui construit déjà le view-model (`mapNetworkWaterQualityDto`) : nouveau champ `familySummaries` sur `NetworkAnalysesViewModel`. Les champs existants restent ; ceux qui ne servent plus sont retirés à la fin (knip le signalera).
- `NetworkAnalysesResults.tsx` est découpé : `VerdictBanner` (notes repliées dans un `<details>`), `FamilyRow` (`<details>`/`<summary>`), et on réutilise `MeasurementTable`, `HistorySparkline` et `SourcesList` à l'intérieur des dépliants.
- Dépliants : `<details>`/`<summary>` natifs. Ils marchent sans JavaScript, au clavier, et respectent la CSP. Ils sont repliés par défaut.
- Nouveaux libellés FR et EN dans `i18n` (« dépasse », « non concluant », « Voir le détail », « Sources et notes »…).
- Les couleurs restent celles d'aujourd'hui (Tailwind zinc/emerald/red/amber, mode clair et sombre).

## Hors périmètre

- Recherche d'adresse, liste des réseaux, pages éditoriales, accueil.
- Récupération des données, API et calcul des comparaisons.
- Nouvelle identité visuelle.

## À éviter

- Faire croire que l'eau est illégale quand seule une norme étrangère est dépassée : la pastille nomme toujours la ou les normes, et le bandeau ARS reste le verdict légal en tête.
- Perdre de l'information : tout ce qui est affiché aujourd'hui doit rester accessible dans un dépliant.

## Vérification

- Tests unitaires du résumé : chaque statut, famille vide, comparaison indisponible, ordre des lignes, rattachement des historiques.
- Tests de `NetworkAnalyses` mis à jour.
- `type-check`, `lint`, `knip` et `test`. Test e2e CSP inchangé.
- Contrôle visuel en local sur Rennes (`035004230`), en clair et en sombre, sur mobile et sur ordinateur.

## Laissé au développeur

- Le libellé exact des pastilles et l'icône du dépliant.
- L'animation d'ouverture (aucune ou très légère).
