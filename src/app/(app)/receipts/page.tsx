import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ReceiptsHome } from "@/components/receipts/receipts-home";
import { getViewer } from "@/lib/viewer";
import { getReceipt, listReceipts } from "@/lib/receipts";

export const metadata: Metadata = { title: "קבלות וחשבוניות" };

const fmt = new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const sp = await searchParams;
  if (viewer.mode === "demo") {
    return (
      <AppShell title="קבלות וחשבוניות" showSearch={false}>
        <div className="card col" style={{ gap: 10, alignItems: "flex-start" }}>
          <div className="fw7">קריאת קבלות</div>
          <div className="fs13 sec">צריך להתחבר ולבחור בית כדי להעלות קבלות.</div>
          <Link href="/login" className="btn btn-primary btn-sm">להתחברות</Link>
        </div>
      </AppShell>
    );
  }
  const list = await listReceipts(viewer.household.id);
  const summaries = await Promise.all(
    list.map(async (r) => ({
      id: r.id,
      source: r.source,
      storeName: r.storeName,
      purchasedOn: r.purchasedOn,
      status: r.status,
      extraction: r.extraction,
      createdAt: fmt.format(r.createdAt),
      itemCount: (await getReceipt(viewer.household.id, r.id)).items.length,
    })),
  );
  return (
    <AppShell title="קבלות וחשבוניות" subtitle="צילום, קובץ, קישור או טקסט — עם מסך אישור לפני הוספה למלאי" showSearch={false}>
      <ReceiptsHome receipts={summaries} initialTab={sp.tab === "link" ? "link" : "upload"} />
    </AppShell>
  );
}
