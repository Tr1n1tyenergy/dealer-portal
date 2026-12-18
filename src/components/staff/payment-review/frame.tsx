import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, MapPin } from "lucide-react";

export function PaymentReviewFrame({
  crumbs,
  lede,
  dealerName,
  stationName,
  backHref,
  backLabel,
  children,
}: {
  crumbs: ReactNode;
  lede: string;
  dealerName: string;
  stationName: string;
  backHref: string;
  backLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="so">
      <header className="so-hero" aria-label="Payment review hero">
        <div className="so-hero__text">
          <div className="so-hero__crumbs">{crumbs}</div>
          <h1>Payment Review &amp; Accounting Receipt</h1>
          <p className="spr-lede">{lede}</p>
          <div className="so-hero__meta">
            <span>
              <Building2 size={14} /> {dealerName}
            </span>
            <span>
              <MapPin size={14} /> {stationName}
            </span>
          </div>
        </div>
      </header>
      <div className="so-wrap">
        <div className="spr">
          <Link href={backHref} className="spr-back">
            <ArrowLeft size={15} strokeWidth={2.2} aria-hidden />
            {backLabel}
          </Link>
          {children}
        </div>
      </div>
    </div>
  );
}
