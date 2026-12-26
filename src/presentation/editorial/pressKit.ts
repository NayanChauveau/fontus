/** Folder of public/ that holds the press kit, served as is by Next. */
export const PRESS_KIT_DIR = "/presse";

export type PressKitFileKey =
  | "release"
  | "logoSvg"
  | "logoPng"
  | "shotHomeLight"
  | "shotCityLight"
  | "shotCityDark"
  | "shotNitratesLight"
  | "shotNitratesDark"
  | "shotMobileLight";

/**
 * Files offered on the About / Press page, labelled by pages.about.files.<key>. The screenshots
 * show networks where every family is compliant: no red in the foreground (communication plan,
 * section 1).
 */
export const PRESS_KIT_FILES: readonly { key: PressKitFileKey; href: string }[] = [
  { key: "release", href: `${PRESS_KIT_DIR}/fontus-communique.pdf` },
  { key: "logoSvg", href: `${PRESS_KIT_DIR}/fontus-logo.svg` },
  { key: "logoPng", href: `${PRESS_KIT_DIR}/fontus-logo-1024.png` },
  { key: "shotHomeLight", href: `${PRESS_KIT_DIR}/fontus-accueil-clair.png` },
  { key: "shotCityLight", href: `${PRESS_KIT_DIR}/fontus-rennes-resultats-clair.png` },
  { key: "shotCityDark", href: `${PRESS_KIT_DIR}/fontus-rennes-resultats-sombre.png` },
  { key: "shotNitratesLight", href: `${PRESS_KIT_DIR}/fontus-fiche-nitrates-clair.png` },
  { key: "shotNitratesDark", href: `${PRESS_KIT_DIR}/fontus-fiche-nitrates-sombre.png` },
  { key: "shotMobileLight", href: `${PRESS_KIT_DIR}/fontus-mobile-rennes-clair.png` },
];
