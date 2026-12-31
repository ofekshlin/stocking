import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { listProducts, listStores } from "@/lib/catalog";

export const metadata: Metadata = { title: "חנויות" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function StoresPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return <AppShell title="חנויות" showSearch={false}><DemoCatalogNotice /></AppShell>;
  }
  const hid = viewer.household.id;
  const [stores, prods] = await Promise.all([listStores(hid), listProducts(hid)]);
  return (
    <AppShell title="חנויות" subtitle="החנויות שבהן אתם קונים" showSearch={false}>
      <CatalogNav active="/catalog/stores" />
      <div>
        <div className="card col" style={{ gap: 6 }}>
          <div className="card-title"><span>חנויות ({stores.length})</span></div>
          {stores.map((s) => (
            <div key={s.id} className="list-row" style={{ padding: "8px 11px" }}>
              <div style={{ flex: 1 }} className="fs13 fw6">🏪 {s.name}</div>
              <span className="fs11 muted">{prods.filter((p) => p.product.defaultStoreId === s.id).length} מוצרים כברירת מחדל</span>
              <OpButton op="store.delete" id={s.id} confirm={"למחוק את החנות " + s.name + "?"}>מחיקה</OpButton>
            </div>
          ))}
          <ManageForm>
            <input type="hidden" name="op" value="store.create" />
            <input className="input" name="name" placeholder="שם החנות" aria-label="שם החנות" required style={{ flex: 1, minWidth: 140 }} />
            <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
          </ManageForm>
        </div>
      </div>
    </AppShell>
  );
}
