import { isLocale, type Locale } from "./messages";

export const LOCALE_STORAGE_KEY = "eau-robinet-locale";
export const LOCALE_COOKIE_NAME = "eau-robinet-locale";
/** `?lang=en` or `?lang=fr` in a link opens the site in that language and keeps it (cookie + storage). */
export const LOCALE_PARAM = "lang";
export const LOCALE_COOKIE_MAX_AGE = 31536000;

export function localeFromParam(value: string | null): Locale | null {
  return isLocale(value) ? value : null;
}

const listeners = new Set<() => void>();

export function resolveLocale(stored: string | null | undefined): Locale {
  const value = stored ?? null;
  return isLocale(value) ? value : "fr";
}

export function applyLocale(locale: Locale) {
  document.documentElement.lang = locale;
}

export function readLocale(): Locale {
  return resolveLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
}

export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function localeCookieSuffix(secure: boolean): string {
  return `Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function persistLocaleCookie(locale: Locale) {
  const secure = window.location.protocol === "https:";
  document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; ${localeCookieSuffix(secure)}`;
}

export function setStoredLocale(locale: Locale) {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  persistLocaleCookie(locale);
  applyLocale(locale);
  for (const listener of listeners) {
    listener();
  }
}

// A valid ?lang= wins over the stored choice and replaces it, as the proxy does for the cookie.
export const LOCALE_BOOTSTRAP_SCRIPT = `(function(){try{var k=${JSON.stringify(LOCALE_STORAGE_KEY)};var q=new URLSearchParams(location.search).get(${JSON.stringify(LOCALE_PARAM)});if(q==="en"||q==="fr"){localStorage.setItem(k,q);}var s=localStorage.getItem(k);if(s==="en"||s==="fr"){document.documentElement.lang=s;document.cookie=${JSON.stringify(LOCALE_COOKIE_NAME)}+"="+s+"; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"");}}catch(e){}})();`;
