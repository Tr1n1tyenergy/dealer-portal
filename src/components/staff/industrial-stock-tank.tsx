"use client";

type Props = {
  pmsLabel: string;
  agoLabel: string;
  pmsQty: string;
  agoQty: string;
  pmsFill?: number;
  agoFill?: number;
};

const VB_W = 1276;
const VB_H = 457;

/** Full glass interior (inside metal bezel). Liquid fills this opening only. */
const PANES = {
  pms: { x: 172, y: 96, w: 353, h: 212 },
  ago: { x: 777, y: 96, w: 365, h: 212 },
} as const;

const BAY = {
  back: "/assets2/img/retail/stock-tank-bay-chamber-back.png?v=56",
  shell: "/assets2/img/retail/stock-tank-bay-shell-cutout.png?v=56",
} as const;

const LIQUID = {
  pms: {
    solid: "#FFCC00",
    stops: ["#FFE566", "#FFCC00", "#E8B400", "#C4920A", "#8A6A00"],
    waveClass: "si-liq--pms",
  },
  ago: {
    solid: "#3551A5",
    stops: ["#6B86D4", "#4A67B8", "#3551A5", "#2A4190", "#1A2F6E"],
    waveClass: "si-liq--ago",
  },
} as const;

export function IndustrialTankBay({
  pmsLabel,
  agoLabel,
  pmsQty,
  agoQty,
  pmsFill = 0.55,
  agoFill = 0.57,
}: Props) {
  return (
    <div className="si-scene" aria-label="Depot fuel storage visualisation">
      <div className="si-scene__stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="si-scene__chamber-back" src={BAY.back} alt="" draggable={false} decoding="async" />

        <FluidPane id="pms" pane={PANES.pms} fill={clampFill(pmsFill)} {...LIQUID.pms} />
        <FluidPane id="ago" pane={PANES.ago} fill={clampFill(agoFill)} paneClass="si-scene__pane--ago" {...LIQUID.ago} />

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="si-scene__shell" src={BAY.shell} alt="" draggable={false} decoding="async" />

        <div className="si-scene__overlay si-scene__overlay--pms">
          <div className="si-scene__label">
            <span className="si-scene__name">{pmsLabel}</span>
            <strong className="si-scene__qty">{pmsQty}</strong>
          </div>
        </div>
        <div className="si-scene__overlay si-scene__overlay--ago">
          <div className="si-scene__label">
            <span className="si-scene__name">{agoLabel}</span>
            <strong className="si-scene__qty">{agoQty}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function FluidPane({
  id,
  pane,
  fill,
  solid,
  stops,
  waveClass,
  paneClass,
}: {
  id: string;
  pane: { x: number; y: number; w: number; h: number };
  fill: number;
  solid: string;
  stops: readonly string[];
  waveClass: string;
  paneClass?: string;
}) {
  const { w, h } = pane;
  const surfaceY = h * (1 - fill);
  const bodyH = Math.max(1, h - surfaceY);
  const amp = Math.max(3.2, h * 0.03);
  const λA = w * 0.5;
  const λB = w * 0.64;
  const bodyId = `si-body-${id}`;
  const glossId = `si-gloss-${id}`;
  const depthId = `si-depth-${id}`;
  const glassId = `si-glass-${id}`;

  return (
    <div
      className={`si-scene__pane${paneClass ? ` ${paneClass}` : ""}`}
      style={{
        ...paneStyle(pane),
        ["--si-wave-a" as string]: `${λA}px`,
        ["--si-wave-b" as string]: `${λB}px`,
      }}
      aria-hidden
    >
      <svg className="si-scene__pane-svg" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stops[0]} />
            <stop offset="22%" stopColor={stops[1]} />
            <stop offset="55%" stopColor={stops[2]} />
            <stop offset="82%" stopColor={stops[3]} />
            <stop offset="100%" stopColor={stops[4]} />
          </linearGradient>
          <linearGradient id={depthId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id={glossId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="40%" stopColor="#ffffff" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={glassId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
            <stop offset="35%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="65%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        {/* Liquid volume — full pane width; shell cutout is the only mask */}
        <rect x="0" y={surfaceY} width={w} height={bodyH + 2} fill={solid} opacity="0.88" />
        <rect x="0" y={surfaceY} width={w} height={bodyH + 2} fill={`url(#${bodyId})`} opacity="0.9" />
        <rect x="0" y={surfaceY} width={w} height={bodyH + 2} fill={`url(#${depthId})`} opacity="0.45" />

        {/* Floor depth contact */}
        <ellipse
          cx={w / 2}
          cy={h - 1}
          rx={w * 0.46}
          ry={Math.max(10, h * 0.055)}
          fill="rgba(0,0,0,0.22)"
        />
        <ellipse
          cx={w * 0.3}
          cy={h - 5}
          rx={w * 0.14}
          ry={Math.max(5, h * 0.03)}
          fill="rgba(255,255,255,0.1)"
        />

        {/* Secondary wave (slower, opposite drift) */}
        <path
          className={`si-liq-wave si-liq-wave--b ${waveClass}`}
          d={waveRibbon(w, surfaceY, amp * 0.65, λB)}
          fill="rgba(255,255,255,0.12)"
        />

        {/* Primary surface wave */}
        <path
          className={`si-liq-wave si-liq-wave--a ${waveClass}`}
          d={waveRibbon(w, surfaceY, amp, λA)}
          fill={`url(#${glossId})`}
        />

        {/* Meniscus highlight */}
        <ellipse
          className="si-liq-sheen"
          cx={w / 2}
          cy={surfaceY + 0.5}
          rx={w * 0.46}
          ry={Math.max(3.2, h * 0.02)}
          fill="rgba(255,255,255,0.4)"
        />

        {/* Travelling caustic / specular */}
        <ellipse
          className="si-liq-glow"
          cx={w * 0.35}
          cy={surfaceY + bodyH * 0.35}
          rx={w * 0.2}
          ry={Math.max(7, bodyH * 0.12)}
          fill="rgba(255,255,255,0.16)"
        />

        {/* Glass face over empty cavity + liquid */}
        <rect x="0" y="0" width={w} height={h} fill={`url(#${glassId})`} className="si-glass-sheen" />
      </svg>
    </div>
  );
}

/** Periodic wave ribbon — seamless under translateX(wavelength). */
function waveRibbon(w: number, y: number, amp: number, wavelength: number) {
  const λ = Math.max(48, wavelength);
  const cycles = 5;
  const x0 = -λ * 1.5;
  const parts: string[] = [`M${x0} ${y}`];
  for (let i = 0; i < cycles; i++) {
    const sx = x0 + i * λ;
    parts.push(
      `C${sx + λ * 0.25} ${y - amp} ${sx + λ * 0.25} ${y - amp} ${sx + λ * 0.5} ${y}`,
    );
    parts.push(
      `C${sx + λ * 0.75} ${y + amp} ${sx + λ * 0.75} ${y + amp} ${sx + λ} ${y}`,
    );
  }
  parts.push(`V${y + amp * 4 + 20}`, `H${x0}`, `Z`);
  return parts.join(" ");
}

function paneStyle(pane: { x: number; y: number; w: number; h: number }) {
  return {
    left: `${(pane.x / VB_W) * 100}%`,
    top: `${(pane.y / VB_H) * 100}%`,
    width: `${(pane.w / VB_W) * 100}%`,
    height: `${(pane.h / VB_H) * 100}%`,
  } as const;
}

function clampFill(v: number) {
  return Math.min(0.78, Math.max(0.2, v));
}

/** @deprecated Prefer IndustrialTankBay scene */
export function IndustrialStockTank() {
  return null;
}
