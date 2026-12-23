"use client";

import { useMemo, useState } from "react";
import { countAction } from "@/app/stock-actions";
import { formatQty } from "@/lib/format";
import type { LiveItem, LocationOption } from "@/lib/inventory-view";
import { useStockAction } from "./use-stock-action";
import { ProductThumb } from "./live-inventory-screen";

export function CountScreen({ items, locations, initialProduct }: { items: LiveItem[]; locations: LocationOption[]; initialProduct?: string }) {
  const [locationId, setLocationId] = useState<string>("");
  const [values, setValues] = useState<Record<string, string>>({});
  const { run, pending } = useStockAction();

  const visible = useMemo(() => {
    const list = locationId ? items.filter((i) => i.locationIds.includes(locationId) || i.defaultLocationId === locationId) : items;
    return initialProduct ? [...list].sort((a, b) => (a.id === initialProduct ? -1 : b.id === initialProduct ? 1 : 0)) : list;
  }, [items, locationId, initialProduct]);

  return (
    <>
      <div className="pills-row" role="tablist" aria-label="ספירה לפי מיקום">
        <button type="button" role="tab" aria-selected={!locationId} className={"pill" + (!locationId ? " active" : "")} onClick={() => setLocationId("")}>כל המיקומים</button>
        {locations.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={locationId === l.id} className={"pill" + (locationId === l.id ? " active" : "")} onClick={() => setLocationId(l.id)}>
            {l.emoji} {l.name}
          </button>
        ))}
      </div>
      <div className="card col" style={{ gap: 6 }}>
        <div className="card-title"><span>ספירת מלאי</span><span className="fs12 muted">הזינו את הכמות שיש בפועל</span></div>
        {visible.length ? visible.map((i) => {
          const v = values[i.id] ?? "";
          return (
            <div key={i.id} className="list-row" style={{ padding: "8px 11px", gap: 8, outline: i.id === initialProduct ? "2px solid var(--primary)" : undefined }}>
              <ProductThumb emoji={i.emoji} imageUrl={i.imageUrl} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="fs13 fw6">{i.name}</div>
                <div className="fs11 muted">רשום: {formatQty(i.quantity, i.unitName, i.unitPlural)}</div>
              </div>
              <input
                className="input"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                aria-label={"כמות שנספרה: " + i.name}
                placeholder={String(i.quantity)}
                value={v}
                onChange={(e) => setValues((s) => ({ ...s, [i.id]: e.target.value }))}
                style={{ width: 84 }}
              />
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={pending || v === ""}
                onClick={() => run(countAction, { productId: i.id, counted: v, locationId: locationId || undefined }, (r) => r.ok && setValues((s) => ({ ...s, [i.id]: "" })))}
              >
                עדכון
              </button>
            </div>
          );
        }) : <div className="fs12 muted">אין מוצרים לספירה.</div>}
      </div>
    </>
  );
}
