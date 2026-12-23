import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { MovementRow } from "@/components/stock/live-product-screen";
import { getViewer } from "@/lib/viewer";
import { listMovements } from "@/lib/stock";
import { toLiveMovement } from "@/lib/inventory-view";
import { dayKey, formatDate } from "@/lib/dates";

export const metadata: Metadata = { title: "יומן תנועות מלאי" };

export default async function StockLogPage({ searchParams }: PageProps<"/stock/log">) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="יומן תנועות מלאי" showSearch={false}>
        <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="fs13 sec">יומן התנועות זמין אחרי התחברות.</div>
          <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
        </div>
      </AppShell>
    );
  }
  const sp = await searchParams;
  const productId = typeof sp.product === "string" ? sp.product : undefined;
  const movements = (await listMovements(viewer.household.id, { productId, limit: 200 })).map(toLiveMovement);
  const groups = new Map<string, typeof movements>();
  for (const m of movements) {
    const key = dayKey(new Date(m.createdAt));
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return (
    <AppShell title="יומן תנועות מלאי" subtitle="היסטוריה של כל שינוי במלאי, עם אפשרות לבטל פעולה" showSearch={false}>
      {productId ? <Link href="/stock/log" className="chip primary" style={{ alignSelf: "flex-start" }}>הצגת כל המוצרים</Link> : null}
      {movements.length ? [...groups.entries()].map(([key, list]) => (
        <div className="card col" key={key} style={{ gap: 6 }}>
          <div className="card-title"><span>{formatDate(new Date(key + "T12:00:00Z"))}</span><span className="fs12 muted">{list.length} פעולות</span></div>
          {list.map((m) => <MovementRow key={m.id} m={m} showProduct={!productId} />)}
        </div>
      )) : <div className="card fs12 muted">אין עדיין תנועות מלאי.</div>}
    </AppShell>
  );
}
