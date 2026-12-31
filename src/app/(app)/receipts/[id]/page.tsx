import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ReceiptReview } from "@/components/receipts/receipt-review";
import { getViewer } from "@/lib/viewer";
import { getReceipt, ReceiptError } from "@/lib/receipts";
import { listLocations, listProducts, listUnits } from "@/lib/catalog";
import { isMeasuredUnit } from "@/lib/receipt-units";

export const metadata: Metadata = { title: "אישור קבלה" };

export default async function ReceiptReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") notFound();
  const { id } = await params;
  const sp = await searchParams;
  const hid = viewer.household.id;
  let data;
  try {
    data = await getReceipt(hid, id);
  } catch (err) {
    if (err instanceof ReceiptError) notFound();
    throw err;
  }
  const [prods, locs, unitRows] = await Promise.all([listProducts(hid), listLocations(hid), listUnits(hid)]);
  return (
    <AppShell title="אישור קבלה" subtitle="בדקו את הפריטים, התאימו אותם למוצרים ואשרו" showSearch={false}>
      <ReceiptReview
        receipt={{
          id: data.receipt.id,
          status: data.receipt.status,
          storeName: data.receipt.storeName,
          purchasedOn: data.receipt.purchasedOn,
          total: data.receipt.total,
          extraction: data.receipt.extraction,
          source: data.receipt.source,
          sourceUrl: data.receipt.sourceUrl,
        }}
        items={data.items.map((i) => ({
          id: i.id,
          rawName: i.rawName,
          barcode: i.barcode,
          quantity: i.quantity,
          price: i.price,
          productId: i.productId,
          kind: i.kind,
          included: i.included,
          bestBefore: i.bestBefore,
          locationId: i.locationId,
          unitId: i.unitId,
        }))}
        products={prods.map((p) => ({ id: p.product.id, name: p.product.name, unitId: p.product.unitId }))}
        units={unitRows.map((u) => ({ id: u.id, name: u.name, measured: isMeasuredUnit(u) }))}
        locations={locs.map((l) => ({ id: l.id, name: l.name }))}
        aiNotice={sp.ai === "1"}
      />
    </AppShell>
  );
}
