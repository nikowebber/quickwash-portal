/**
 * After a new deploy, a tab that was opened before it still points at the old build's
 * server actions and scripts. Next.js then says "Server Action … was not found on the server".
 * Reloading the page picks up the new build. (Vercel's Skew Protection would avoid this, but it's a Pro feature.)
 */
export const STALE_MESSAGE = "The portal was updated while this page was open. Reload the page and try again.";

export function isStaleDeploy(err: unknown) {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? "");
  return /Server Action .*(was )?not found|Failed to find Server Action|ChunkLoadError|Loading chunk .* failed/i.test(msg);
}
