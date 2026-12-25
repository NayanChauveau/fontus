"use client";

import { useSyncExternalStore } from "react";

function subscribe(): () => void {
  return () => {};
}

/**
 * Shows an email address without ever putting it whole in the server HTML.
 * The server (and a browser without JavaScript) gets "user (at) domain" as
 * plain text; once hydrated, the client joins the parts into a mailto: link.
 */
export function ObfuscatedEmail({
  user,
  domain,
  atLabel,
  className,
}: {
  user: string;
  domain: string;
  atLabel: string;
  className?: string;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!hydrated) {
    return (
      <span>
        {user} ({atLabel}) {domain}
      </span>
    );
  }
  const address = [user, domain].join("@");
  return (
    <a href={`mailto:${address}`} className={className}>
      {address}
    </a>
  );
}
