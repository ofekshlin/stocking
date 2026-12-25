import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { CatalogNav } from "@/components/catalog/catalog-nav";
import { ManageForm, OpButton } from "@/components/catalog/manage-forms";
import { getViewer } from "@/lib/viewer";
import { listCategories, listProducts } from "@/lib/catalog";

export const metadata: Metadata = { title: "קטגוריות" };

function DemoCatalogNotice() {
  return (
    <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
      <div className="fw7">הקטלוג נשמר במסד הנתונים של הבית</div>
      <div className="fs13 sec">במצב הדגמה מוצגים נתוני דוגמה בלבד. כדי לנהל מיקומים, מוצרים, יחידות וחנויות צריך להתחבר ולבחור בית.</div>
      <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
    </div>
  );
}

export default async function CategoriesPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return <AppShell title="קטגוריות" showSearch={false}><DemoCatalogNotice /></AppShell>;
  }
  const hid = viewer.household.id;
  const [cats, prods] = await Promise.all([listCategories(hid), listProducts(hid)]);
  return (
    <AppShell title="קטגוריות" subtitle="קבוצות מוצרים, מחלקה בסופר וימי תפוגה כברירת מחדל" showSearch={false}>
      <CatalogNav active="/catalog/categories" />
      <div className="card col" style={{ gap: 6 }}>
        {cats.map((c) => (
          <div key={c.id} className="list-row" style={{ padding: "9px 11px" }}>
            <div style={{ flex: 1 }}>
              <div className="fs13 fw6">{c.name}</div>
              <div className="fs11 muted">{[c.storeDepartment ? "מחלקה: " + c.storeDepartment : null, c.defaultShelfLifeDays ? "תפוגה כברירת מחדל: " + c.defaultShelfLifeDays + " ימים" : null, prods.filter((p) => p.product.categoryId === c.id).length + " מוצרים"].filter(Boolean).join(" · ")}</div>
            </div>
            <OpButton op="category.delete" id={c.id} confirm={"למחוק את הקטגוריה " + c.name + "?"}>מחיקה</OpButton>
          </div>
        ))}
      </div>
      <div className="card col" style={{ gap: 10 }}>
        <div className="card-title"><span>קטגוריה חדשה</span></div>
        <ManageForm>
          <input type="hidden" name="op" value="category.create" />
          <input className="input" name="name" placeholder="שם הקטגוריה" aria-label="שם הקטגוריה" required style={{ flex: 1, minWidth: 140 }} />
          <input className="input" name="storeDepartment" placeholder="מחלקה בסופר" aria-label="מחלקה בסופר" style={{ flex: 1, minWidth: 120 }} />
          <input className="input" name="defaultShelfLifeDays" type="number" min="0" placeholder="ימי תפוגה" aria-label="ימי תפוגה כברירת מחדל" style={{ width: 110 }} />
          <button type="submit" className="btn btn-primary btn-sm">הוספה</button>
        </ManageForm>
      </div>
    </AppShell>
  );
}
