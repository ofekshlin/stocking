import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { listConversions, listProducts, listUnits } from "@/lib/catalog";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "יחידות מידה והמרות" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function UnitsPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return <AppShell title="יחידות מידה והמרות" showSearch={false}><DemoCatalogNotice /></AppShell>;
  }
  const hid = viewer.household.id;
  const [units, conversions, prods] = await Promise.all([listUnits(hid), listConversions(hid), listProducts(hid)]);
  const unitName = (id: string) => units.find((u) => u.id === id)?.name ?? "?";
  const productName = (id: string | null) => (id ? prods.find((p) => p.product.id === id)?.product.name ?? "מוצר שנמחק" : null);
  return (
    <AppShell title="יחידות מידה והמרות" subtitle="למשל חבילה מול יחידות, ק״ג מול גרם" showSearch={false}>
      <CatalogNav active="/catalog/units" />
      <div className="wide-split">
        <div className="card col" style={{ gap: 6 }}>
          <div className="card-title"><span>יחידות ({units.length})</span></div>
          {units.map((u) => (
            <div key={u.id} className="list-row" style={{ padding: "8px 11px" }}>
              <div style={{ flex: 1 }}><span className="fs13 fw6">{u.name}</span>{u.pluralName ? <span className="fs11 muted"> · רבים: {u.pluralName}</span> : null}</div>
              <OpButton op="unit.delete" id={u.id} confirm={"למחוק את היחידה " + u.name + "?"}>מחיקה</OpButton>
            </div>
          ))}
          <ManageForm>
            <input type="hidden" name="op" value="unit.create" />
            <input className="input" name="name" placeholder="יחידה" aria-label="שם היחידה" required style={{ flex: 1, minWidth: 100 }} />
            <input className="input" name="pluralName" placeholder="צורת רבים" aria-label="צורת רבים" style={{ flex: 1, minWidth: 100 }} />
            <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
          </ManageForm>
        </div>
        <div className="card col" style={{ gap: 6 }}>
          <div className="card-title"><span>המרות ({conversions.length})</span></div>
          {conversions.map((c) => (
            <div key={c.id} className="list-row" style={{ padding: "8px 11px" }}>
              <div style={{ flex: 1 }}>
                <div className="fs13 fw6">1 {unitName(c.fromUnitId)} = {formatNumber(c.factor)} {unitName(c.toUnitId)}</div>
                <div className="fs11 muted">{c.productId ? "רק עבור: " + productName(c.productId) : "כללי לכל המוצרים"}</div>
              </div>
              <OpButton op="conversion.delete" id={c.id}>מחיקה</OpButton>
            </div>
          ))}
          <ManageForm className="col">
            <input type="hidden" name="op" value="conversion.create" />
            <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
              <span className="fs13">1</span>
              <select className="input" name="fromUnitId" aria-label="יחידת מקור" required style={{ width: "auto", flex: 1 }}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <span className="fs13">=</span>
              <input className="input" name="factor" type="number" step="any" min="0" placeholder="כמות" aria-label="מקדם המרה" required style={{ width: 90 }} />
              <select className="input" name="toUnitId" aria-label="יחידת יעד" required style={{ width: "auto", flex: 1 }}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="row-center" style={{ gap: 6, flexWrap: "wrap" }}>
              <select className="input" name="productId" aria-label="מוצר (אופציונלי)" defaultValue="" style={{ flex: 1 }}>
                <option value="">כללי לכל המוצרים</option>
                {prods.map((p) => <option key={p.product.id} value={p.product.id}>רק עבור {p.product.name}</option>)}
              </select>
              <button type="submit" className="btn btn-primary btn-sm">הוספת המרה</button>
            </div>
          </ManageForm>
          <div className="fs11 muted">ההמרה עובדת גם בכיוון ההפוך. המרה של מוצר מסוים גוברת על המרה כללית.</div>
        </div>
      </div>
    </AppShell>
  );
}
