/** Shared DOM helpers for brand loaders — which content is on screen, and when it is ready. */

const PORTAL_SHELL =
  ".dp-content, .sp-main, .tri-main, .msh-main, main.mh";

/** Prefer the portal shell for the current URL so a leftover login/access node is not fingerprinted. */
export function contentRoot(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const path = window.location.pathname;

  if (path.startsWith("/dealer") || path.startsWith("/depot")) {
    return document.querySelector<HTMLElement>(".dp-content");
  }
  if (path.startsWith("/intelligence")) {
    // Never fall back to login `.dl` — that caused splash/orbit to dismiss too early.
    return document.querySelector<HTMLElement>(".sp-main, .tri-main, .msh-main, main.mh");
  }
  if (path.startsWith("/access")) {
    return document.querySelector<HTMLElement>(".tri-access, main");
  }
  return document.querySelector<HTMLElement>(`${PORTAL_SHELL}, .tri-access, main`);
}

/** True when a real portal/module shell for this path is in the DOM. */
export function portalShellPresent(path = typeof window !== "undefined" ? window.location.pathname : ""): boolean {
  if (typeof document === "undefined") return false;
  if (path.startsWith("/dealer") || path.startsWith("/depot")) {
    return Boolean(document.querySelector(".dp-content"));
  }
  if (path.startsWith("/intelligence") && !path.endsWith("/login")) {
    return Boolean(document.querySelector(".sp-main, .tri-main, .msh-main, main.mh"));
  }
  if (path.startsWith("/access") || path.endsWith("/login")) {
    return Boolean(document.querySelector(".tri-access, .dl, main"));
  }
  return Boolean(document.querySelector(PORTAL_SHELL));
}

/** "loading" while a route skeleton is up; otherwise a fingerprint of the current view. */
export function contentSignature(root = contentRoot()): string {
  if (!root) return "";
  if (root.querySelector(".bl-page")) return "loading";
  const heading = root.querySelector("h1, h2")?.textContent?.trim() ?? "";
  return `${heading}|${root.childElementCount}|${root.innerText.length}`;
}

/** True when the welcome splash (not the preview) is covering the app. */
export function splashIsCovering(): boolean {
  if (typeof document === "undefined") return false;
  const splash = document.querySelector(".bl-splash");
  return Boolean(splash && !splash.classList.contains("is-leaving"));
}

/** Destination path has a real portal shell ready (not a route skeleton), and we are off login. */
export function destinationContentReady(fromPath: string): boolean {
  if (typeof window === "undefined") return false;
  const here = `${window.location.pathname}${window.location.search}`;
  const fromKey = fromPath.split(/[?#]/)[0]?.replace(/\/$/, "") || "/";
  const hereKey = here.split(/[?#]/)[0]?.replace(/\/$/, "") || "/";
  const path = window.location.pathname;

  if (path.endsWith("/login")) return false;

  // Still on the splash start URL when that start was login/access.
  const startWasAuth =
    fromKey.endsWith("/login") || fromKey === "/access" || fromKey.endsWith("/access");
  if (hereKey === fromKey && startWasAuth) return false;

  if (!portalShellPresent(path)) return false;
  return contentSignature() !== "loading";
}
