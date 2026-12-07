"use client";

import Link from "next/link";
import { useTrackedRouter } from "@/lib/ui/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Clock3,
  Droplets,
  Fuel,
  Info,
  Layers,
  Link2,
  MapPin,
  MoreVertical,
  RefreshCw,
  Warehouse,
} from "lucide-react";
import type { WarehouseStockSnapshot } from "@/lib/integrations/odoo/warehouse-stock";
import { IndustrialTankBay } from "@/components/staff/industrial-stock-tank";
import "@/app/intelligence/retail/(home)/stock-inventory/stock-inventory.css";

type WarehouseOption = { key: string; name: string };
type Unit = "L" | "m3";

function formatStamp(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Nairobi",
  });
}

function formatQty(litres: number | null, unit: Unit): string {
  if (litres == null) return "—";
  if (unit === "L") return `${Math.round(litres).toLocaleString("en-KE")} L`;
  const m3 = litres / 1000;
  return `${m3.toLocaleString("en-KE", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })} m³`;
}

function statusMeta(status: WarehouseStockSnapshot["status"]) {
  switch (status) {
    case "connected":
      return { label: "Connected to Odoo", tone: "ok" as const };
    case "mock":
      return { label: "Mock mode — live stock unavailable", tone: "warn" as const };
    case "unconfigured":
      return { label: "Odoo not configured", tone: "warn" as const };
    default:
      return { label: "Unable to retrieve stock", tone: "err" as const };
  }
}

export function StockInventoryClient({
  warehouses,
  selectedKey,
  stock,
}: {
  warehouses: WarehouseOption[];
  selectedKey: string;
  stock: WarehouseStockSnapshot;
}) {
  const router = useTrackedRouter();
  const [unit, setUnit] = useState<Unit>("L");
  const [menuOpen, setMenuOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  const status = statusMeta(stock.status);

  const available = stock.pmsLitres != null && stock.agoLitres != null;
  const total = stock.totalLitres;
  const pmsShare =
    available && total && total > 0 ? (stock.pmsLitres! / total) * 100 : null;
  const agoShare =
    available && total && total > 0 ? (stock.agoLitres! / total) * 100 : null;

  const fills = useMemo(() => {
    if (!available || !total || total <= 0) return { pms: 0.55, ago: 0.57 };
    const p = Math.min(0.7, Math.max(0.42, 0.42 + (stock.pmsLitres! / total) * 0.35));
    const a = Math.min(0.7, Math.max(0.42, 0.42 + (stock.agoLitres! / total) * 0.35));
    return { pms: p, ago: a };
  }, [available, stock.agoLitres, stock.pmsLitres, total]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function navigate(warehouse: string, refresh = false) {
    const qs = new URLSearchParams({ warehouse });
    if (refresh) qs.set("refresh", String(Date.now()));
    startTransition(() => {
      router.push(`/intelligence/retail/stock-inventory?${qs.toString()}`);
      router.refresh();
    });
  }

  return (
    <div className="si">
      <header className="so-hero" aria-label="Stock & Inventory hero">
        <div className="so-hero__text">
          <div className="so-hero__eyebrow">Operations</div>
          <h1>Stock &amp; Inventory</h1>
          <p>Monitor depot fuel stock levels integrated with Odoo inventory.</p>
        </div>
      </header>

      <section className="si-select" aria-label="Warehouse selection">
        <div className="si-select__intro">
          <span className="si-ico" aria-hidden>
            <Warehouse size={18} strokeWidth={2.1} />
          </span>
          <div className="si-select__intro-copy">
            <strong>Select Warehouse</strong>
            <span>Choose a loading terminal to view stock levels.</span>
          </div>
        </div>

        <label className="si-select__field">
          <MapPin size={16} aria-hidden className="si-select__pin" />
          <span className="sr-only">Warehouse</span>
          <select
            value={selectedKey}
            disabled={pending}
            onChange={(e) => navigate(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.key} value={w.key}>
                {w.name}
              </option>
            ))}
          </select>
        </label>

        <div className="si-select__meta">
          <div className="si-select__meta-row">
            <MapPin size={14} aria-hidden />
            <strong title={stock.warehouseName}>{stock.warehouseName}</strong>
          </div>
          <div className="si-select__meta-row is-muted">
            <Clock3 size={13} aria-hidden />
            <span>Last updated: {formatStamp(stock.retrievedAt)}</span>
          </div>
        </div>

        <div
          className={`si-odoo-pill si-odoo-pill--${status.tone}`}
          title={stock.message ?? undefined}
        >
          <Link2 size={13} aria-hidden />
          {status.label}
        </div>

        <button
          type="button"
          className="si-refresh"
          disabled={pending}
          onClick={() => navigate(selectedKey, true)}
        >
          <RefreshCw size={15} className={pending ? "is-spin" : undefined} aria-hidden />
          Refresh
        </button>

        <div className="si-more" ref={menuRef}>
          <button
            type="button"
            className="si-more__btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="More inventory actions"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <MoreVertical size={16} aria-hidden />
          </button>
          {menuOpen ? (
            <div className="si-more__menu" role="menu">
              <button
                type="button"
                role="menuitem"
                disabled={pending}
                onClick={() => {
                  setMenuOpen(false);
                  navigate(selectedKey, true);
                }}
              >
                Force refresh
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <div className="si-body">
        <section className="si-card si-levels">
          <header className="si-card__head">
            <div className="si-card__title">
              <span className="si-ico" aria-hidden>
                <Droplets size={16} strokeWidth={2.1} />
              </span>
              <div className="si-card__title-copy">
                <h2>Current Stock Levels</h2>
                <p>Live inventory from Odoo for {stock.warehouseName}.</p>
              </div>
            </div>
            <div className="si-unit" role="group" aria-label="Display unit">
              <button
                type="button"
                className={unit === "L" ? "is-active" : undefined}
                aria-pressed={unit === "L"}
                onClick={() => setUnit("L")}
              >
                Liters (L)
              </button>
              <button
                type="button"
                className={unit === "m3" ? "is-active" : undefined}
                aria-pressed={unit === "m3"}
                onClick={() => setUnit("m3")}
              >
                Cubic Meters (m³)
              </button>
            </div>
          </header>

          {!available ? (
            <p className="si-unavailable" role="status">
              {stock.message || "Stock quantities are unavailable."} This is not shown as zero
              stock.
            </p>
          ) : (
            <IndustrialTankBay
              pmsLabel="PMS (Super)"
              agoLabel="AGO (Diesel)"
              pmsQty={formatQty(stock.pmsLitres, unit)}
              agoQty={formatQty(stock.agoLitres, unit)}
              pmsFill={fills.pms}
              agoFill={fills.ago}
            />
          )}
        </section>

        <div className="si-side">
          <aside className="si-card si-summary">
            <header className="si-card__head">
              <div className="si-card__title">
                <span className="si-ico" aria-hidden>
                  <Layers size={16} strokeWidth={2.1} />
                </span>
                <div className="si-card__title-copy">
                  <h2>Stock Summary</h2>
                  <p>Key inventory snapshot for {stock.warehouseName}.</p>
                </div>
              </div>
            </header>
            <ul className="si-summary__list">
              <li>
                <span className="si-summary__icon si-summary__icon--pms" aria-hidden>
                  <Droplets size={15} />
                </span>
                <span className="si-summary__label">PMS (Super)</span>
                <strong className="si-summary__qty">{formatQty(stock.pmsLitres, unit)}</strong>
                <span className="si-summary__share">
                  {pmsShare == null ? "—" : `${Math.round(pmsShare)}%`}
                </span>
              </li>
              <li>
                <span className="si-summary__icon si-summary__icon--ago" aria-hidden>
                  <Droplets size={15} />
                </span>
                <span className="si-summary__label">AGO (Diesel)</span>
                <strong className="si-summary__qty">{formatQty(stock.agoLitres, unit)}</strong>
                <span className="si-summary__share">
                  {agoShare == null ? "—" : `${Math.round(agoShare)}%`}
                </span>
              </li>
            </ul>
            <div className="si-summary__total">
              <span className="si-summary__icon si-summary__icon--total" aria-hidden>
                <Fuel size={15} />
              </span>
              <span className="si-summary__label">Total Stock</span>
              <strong>{formatQty(stock.totalLitres, unit)}</strong>
            </div>
          </aside>

          <aside className="si-card si-breakdown">
            <header className="si-card__head">
              <div className="si-card__title">
                <span className="si-ico" aria-hidden>
                  <Fuel size={16} strokeWidth={2.1} />
                </span>
                <div className="si-card__title-copy">
                  <h2>Inventory Breakdown</h2>
                  <p>Product composition of on-hand stock.</p>
                </div>
              </div>
            </header>
            {pmsShare == null || agoShare == null ? (
              <p className="si-breakdown__empty">
                Composition unavailable until stock is retrieved.
              </p>
            ) : (
              <div className="si-breakdown__body">
                <div className="si-breakdown__meta">
                  <strong className="si-breakdown__volume">
                    {formatQty(stock.totalLitres, unit)}
                  </strong>
                  <span className="si-breakdown__split">
                    {pmsShare.toFixed(1)}% PMS · {agoShare.toFixed(1)}% AGO
                  </span>
                </div>
                <div
                  className="si-breakdown__bar"
                  role="img"
                  aria-label={`PMS ${pmsShare.toFixed(1)} percent, AGO ${agoShare.toFixed(1)} percent of on-hand stock`}
                >
                  <span className="is-pms" style={{ width: `${pmsShare}%` }} />
                  <span className="is-ago" style={{ width: `${agoShare}%` }} />
                </div>
                <div className="si-breakdown__legend">
                  <span>
                    <i className="is-pms" aria-hidden /> PMS {pmsShare.toFixed(1)}%
                  </span>
                  <span>
                    <i className="is-ago" aria-hidden /> AGO {agoShare.toFixed(1)}%
                  </span>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      <footer className="si-status">
        <div className="si-status__left">
          <span className="si-ico si-ico--sm" aria-hidden>
            <Info size={14} strokeWidth={2.2} />
          </span>
          <p>
            Integrated with Odoo Inventory — Stock quantities are retrieved from the Odoo warehouse
            inventory for the selected depot.
          </p>
        </div>
        <div className="si-status__right">
          <span className={`si-odoo-pill si-odoo-pill--${status.tone}`}>{status.label}</span>
          <Link
            href={`/intelligence/retail/stock-inventory?warehouse=${selectedKey}&refresh=${Date.now()}`}
            className="si-status__force"
            onClick={(e) => {
              e.preventDefault();
              navigate(selectedKey, true);
            }}
          >
            Force refresh
          </Link>
        </div>
      </footer>
    </div>
  );
}
