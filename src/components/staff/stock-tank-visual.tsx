/** Illustrative industrial tank — liquid level is decorative, not a capacity %. */
export function StockTankVisual({
  product,
  litresLabel,
}: {
  product: "PMS" | "AGO";
  litresLabel: string;
}) {
  const fill = product === "PMS" ? "#FFCC00" : "#3551A5";
  const fillHi = product === "PMS" ? "#FFE066" : "#5B74C4";
  return (
    <svg
      className="si-tank-svg"
      viewBox="0 0 160 220"
      role="img"
      aria-label={`${product} stock ${litresLabel}`}
    >
      <defs>
        <linearGradient id={`shell-${product}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#dbe3ef" />
          <stop offset="45%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#c5d0e0" />
        </linearGradient>
        <linearGradient id={`liquid-${product}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillHi} />
          <stop offset="100%" stopColor={fill} />
        </linearGradient>
        <clipPath id={`clip-${product}`}>
          <rect x="28" y="36" width="104" height="150" rx="18" />
        </clipPath>
      </defs>
      {/* Legs */}
      <rect x="40" y="188" width="10" height="22" rx="2" fill="#94a3b8" />
      <rect x="110" y="188" width="10" height="22" rx="2" fill="#94a3b8" />
      {/* Shell */}
      <rect
        x="28"
        y="36"
        width="104"
        height="150"
        rx="18"
        fill={`url(#shell-${product})`}
        stroke="rgba(10,35,91,0.22)"
        strokeWidth="2"
      />
      {/* Roof rail */}
      <rect x="22" y="28" width="116" height="12" rx="4" fill="#94a3b8" />
      <circle cx="40" cy="34" r="3" fill="#64748b" />
      <circle cx="80" cy="34" r="3" fill="#64748b" />
      <circle cx="120" cy="34" r="3" fill="#64748b" />
      {/* Ladder */}
      <g stroke="#64748b" strokeWidth="2" fill="none">
        <line x1="132" y1="48" x2="132" y2="170" />
        <line x1="142" y1="48" x2="142" y2="170" />
        <line x1="132" y1="60" x2="142" y2="60" />
        <line x1="132" y1="80" x2="142" y2="80" />
        <line x1="132" y1="100" x2="142" y2="100" />
        <line x1="132" y1="120" x2="142" y2="120" />
        <line x1="132" y1="140" x2="142" y2="140" />
        <line x1="132" y1="160" x2="142" y2="160" />
      </g>
      {/* Decorative liquid — fixed illustrative level, not capacity-based */}
      <g clipPath={`url(#clip-${product})`}>
        <rect x="28" y="100" width="104" height="86" fill={`url(#liquid-${product})`} />
        <ellipse cx="80" cy="100" rx="52" ry="10" fill={fillHi} opacity="0.9" />
      </g>
      <text
        x="80"
        y="148"
        textAnchor="middle"
        fontFamily="inherit"
        fontSize="13"
        fontWeight="750"
        fill={product === "PMS" ? "#0A235B" : "#FFFFFF"}
      >
        {product}
      </text>
    </svg>
  );
}
