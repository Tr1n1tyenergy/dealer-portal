"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { CircleCheck, Layers, Shield } from "lucide-react";
import { SPLASH_START_EVENT, takeSplash } from "@/lib/ui/loader-routes";
import { lockPageBehindLoader } from "@/lib/ui/loader-lock";
import { navigation, useNavigationSnapshot } from "@/lib/ui/navigation";
import type { NavSnapshot } from "@/lib/ui/navigation-store";
import "./sign-in-splash.css";

const STAGES = [
  { id: "data", label: "Loading data", Icon: Layers },
  { id: "setup", label: "Setting things up", Icon: Shield },
  { id: "ready", label: "Almost ready", Icon: CircleCheck },
] as const;

function keepSplashChrome(el: HTMLElement) {
  return (
    el.classList.contains("bl-splash") ||
    el.classList.contains("bl-overlay") ||
    el.classList.contains("a11y-menu")
  );
}

/** Sign-in surfaces: the splash is never "done" while one of these is the committed route. */
function isAuthRoute(key: string | null) {
  if (!key) return true;
  const path = key.split("?")[0];
  return path === "/" || path === "/access" || path.endsWith("/login");
}

/**
 * Real phase of the post-sign-in load: 0 waiting for the portal route, 1 route committed but
 * its server content is still streaming, 2 content in and only critical client data left.
 */
function splashStage(snap: NavSnapshot) {
  if (snap.phase === "pending" ? !snap.committed : isAuthRoute(snap.route)) return 0;
  if (snap.boundaries > 0) return 1;
  return 2;
}

function splashDone(snap: NavSnapshot) {
  if (snap.phase === "failed") return true;
  if (snap.phase === "pending" || isAuthRoute(snap.route)) return false;
  return snap.boundaries === 0 && snap.holds === 0;
}

/**
 * The brand moment shown once after signing in. PortalLogin marks it and announces it; it covers
 * the login form while the first portal page loads, and leaves when the navigation store reports
 * that page ready. Pass `preview` for a sticky local demo (e.g. /dev/welcome-splash).
 */
export function SignInSplash({ preview = false }: { preview?: boolean }) {
  const { data } = useSession();
  const snap = useNavigationSnapshot();
  const [on, setOn] = useState(preview);
  const [nameWidth, setNameWidth] = useState(160);
  const nameRef = useRef<HTMLSpanElement>(null);

  // Start: on a sign-in announced by PortalLogin, or on mount after a full reload.
  useEffect(() => {
    if (preview) return;
    const begin = () => {
      if (!takeSplash(window.sessionStorage)) return;
      // Claim the screen before PortalLogin starts the navigation, so the view loader stays out.
      navigation.setSplash(true);
      setOn(true);
    };
    begin();
    window.addEventListener(SPLASH_START_EVENT, begin);
    return () => window.removeEventListener(SPLASH_START_EVENT, begin);
  }, [preview]);

  const done = !preview && on && splashDone(snap);

  useLayoutEffect(() => {
    if (!done) return;
    navigation.setSplash(false);
    setOn(false);
  }, [done]);

  // Escape or a click hands the rest of the wait to the view loader.
  // Do not time out the splash early: that flashes "Preparing your …" under the chrome
  // (ViewChangeLoader) while RSC is still pending — the bug we see on localhost vs prod.
  useEffect(() => {
    if (!on || preview) return;
    const leave = () => {
      navigation.setSplash(false);
      setOn(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("splash:skip", leave);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("splash:skip", leave);
    };
  }, [on, preview]);

  useLayoutEffect(() => {
    if (!on || preview) return;
    return lockPageBehindLoader(keepSplashChrome);
  }, [on, preview]);

  const stage = preview ? 1 : splashStage(snap);

  useLayoutEffect(() => {
    if (!on || !nameRef.current) return;
    const measure = () => setNameWidth(Math.max(96, Math.ceil(nameRef.current!.getBoundingClientRect().width)));
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(nameRef.current);
    return () => observer?.disconnect();
  }, [on, data?.user?.firstName, preview]);

  if (!on) return null;
  const firstName = preview ? "Super" : data?.user?.firstName?.trim() || "there";
  const underlineW = Math.max(120, nameWidth + 12);
  const underlineH = Math.round(underlineW * 0.12);

  return (
    <div
      className="bl-splash"
      role="status"
      aria-live="polite"
      aria-busy="true"
      onClick={preview ? undefined : () => window.dispatchEvent(new Event("splash:skip"))}
      onMouseDown={preview ? undefined : (event) => event.preventDefault()}
    >
      <div className="bl-splash__frame">
        <div className="bl-splash__art-col" aria-hidden="true">
          <div className="bl-splash__art-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element -- decorative brand artwork */}
            <img
              className="bl-splash-art"
              src="/assets2/img/brand/trinity-splash.webp"
              alt=""
              width={900}
              height={900}
            />
            <span className="bl-splash__shadow" />
          </div>
        </div>

        <div className="bl-splash__copy">
          <p className="bl-splash__brand">
            <span>Trinity Retail Intelligence</span>
            <i className="bl-splash__brand-line" aria-hidden="true" />
          </p>

          <div className="bl-splash__hello">
            <p className="bl-splash__welcome">Welcome back,</p>
            <p className="bl-splash__name">
              <span ref={nameRef}>{firstName}</span>
              <svg
                className="bl-splash__underline"
                viewBox={`0 0 ${underlineW} ${underlineH}`}
                width={underlineW}
                height={underlineH}
                aria-hidden="true"
              >
                <path
                  d={`M ${underlineW * 0.02} ${underlineH * 0.72} C ${underlineW * 0.28} ${underlineH * 0.18}, ${underlineW * 0.72} ${underlineH * 0.18}, ${underlineW * 0.98} ${underlineH * 0.72}`}
                  fill="none"
                  stroke="#FFCC00"
                  strokeWidth="6"
                  strokeLinecap="round"
                  pathLength="1"
                />
              </svg>
            </p>
          </div>

          <p className="bl-splash__sub">Preparing your workspace...</p>

          <div className="bl-splash__progress" aria-hidden="true">
            <span className="bl-splash__progress-bar" />
          </div>

          <ul className="bl-splash__stages" aria-hidden="true">
            {STAGES.map((item, index) => {
              const Icon = item.Icon;
              const state = index < stage ? "is-done" : index === stage ? "is-active" : "is-next";
              return (
                <li key={item.id} className={`bl-splash__stage ${state}`}>
                  {index > 0 ? <span className="bl-splash__stage-rule" aria-hidden="true" /> : null}
                  <Icon size={22} strokeWidth={1.85} aria-hidden="true" />
                  <span>{item.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <span className="bl-sr">Preparing your workspace</span>
    </div>
  );
}
