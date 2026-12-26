const HUBEAU_HOST = "hubeau.eaufrance.fr";

/**
 * Parses a pagination link (`next`) from a Hub’Eau response and returns it as
 * an https:// URL on the official host. Since December 2026 Hub’Eau writes
 * these links in http:// although it serves the API over https://: such a
 * link is upgraded to https://, never followed in clear. Any other host,
 * scheme, port or credentials is refused, so a response cannot send the
 * server elsewhere.
 */
export function parseHubeauUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("HUBEAU_UNTRUSTED_NEXT");
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.hostname !== HUBEAU_HOST ||
    url.port !== "" ||
    url.username !== "" ||
    url.password !== ""
  ) {
    throw new Error("HUBEAU_UNTRUSTED_NEXT");
  }
  url.protocol = "https:";
  return url;
}
