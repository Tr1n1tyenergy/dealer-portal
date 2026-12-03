/**
 * While a brand loader covers the screen, stop the page underneath from taking
 * clicks, focus, or password-manager autofill. Portal headers stay active and
 * visible; only content regions (and non-chrome body children) are locked.
 * Re-applies when React replaces body children mid-navigation.
 */

const CONTENT_LOCK_SELECTORS = [".sp-main", ".dp-content", "main"];

export function lockPageBehindLoader(keep: (el: HTMLElement) => boolean) {
  if (typeof document === "undefined") return () => {};

  const locked = new Set<HTMLElement>();

  const isChrome = (el: HTMLElement) =>
    Boolean(
      el.classList.contains("sp-header") ||
        el.classList.contains("dp-topbar") ||
        el.closest(".sp-header, .dp-topbar")
    );

  const apply = () => {
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      !keep(active) &&
      !active.closest(".bl-overlay, .bl-splash, .sp-header, .dp-topbar, .a11y-menu")
    ) {
      active.blur();
    }
    document.documentElement.setAttribute("data-bl-lock", "1");

    const contentTargets = CONTENT_LOCK_SELECTORS.flatMap((sel) =>
      Array.from(document.querySelectorAll<HTMLElement>(sel))
    );

    const targets =
      contentTargets.length > 0
        ? contentTargets
        : Array.from(document.body.children).filter(
            (child): child is HTMLElement => child instanceof HTMLElement
          );

    for (const el of targets) {
      if (keep(el)) continue;
      if (el.hasAttribute("data-bl-lock-skip")) continue;
      if (isChrome(el)) continue;
      if (el.classList.contains("bl-overlay") || el.classList.contains("bl-splash")) continue;
      if (el.classList.contains("a11y-menu")) continue;
      if (!el.inert) {
        el.inert = true;
        locked.add(el);
      }
    }
  };

  apply();
  const observer = new MutationObserver(apply);
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    document.documentElement.removeAttribute("data-bl-lock");
    for (const el of locked) el.inert = false;
    locked.clear();
  };
}
