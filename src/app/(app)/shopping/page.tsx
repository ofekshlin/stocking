import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ShoppingScreen } from "@/components/screens/shopping-screen";
import { LiveShoppingScreen } from "@/components/shopping/live-shopping-screen";
import { getViewer } from "@/lib/viewer";
import { estimateCost, listItems, listLists } from "@/lib/shopping";

export const metadata: Metadata = { title: "רשימת קניות" };

export default async function ShoppingPage({ searchParams }: PageProps<"/shopping">) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="רשימת קניות משותפת" subtitle="מסודרת לפי מחלקות בסופר ומסונכרנת בזמן אמת" searchPlaceholder="הוסיפו פריט, הדביקו רשימה או הכתיבו בקול...">
        <ShoppingScreen />
      </AppShell>
    );
  }
  const sp = await searchParams;
  const hid = viewer.household.id;
  const lists = await listLists(hid);
  const requested = typeof sp.list === "string" ? sp.list : null;
  const active = lists.find((l) => l.id === requested) ?? lists.find((l) => l.isDefault) ?? lists[0];
  const items = await listItems(hid, active.id);
  const estimate = await estimateCost(hid, items);
  return (
    <AppShell title="רשימת קניות משותפת" subtitle={viewer.household.name + " · מסודרת לפי מחלקות בסופר"} searchPlaceholder="חיפוש ברשימת הקניות...">
      <LiveShoppingScreen
        lists={lists.map((l) => ({ id: l.id, name: l.name, openCount: l.openCount, isDefault: l.isDefault }))}
        activeListId={active.id}
        items={items.map((i) => ({
          id: i.id,
          productId: i.productId,
          name: i.name,
          quantity: i.quantity,
          unitName: i.unitName,
          unitPlural: i.unitPlural,
          note: i.note,
          source: i.source,
          checked: i.checked,
          checkedByName: i.checkedByName,
          pickedQuantity: i.pickedQuantity,
          department: i.department,
          emoji: i.emoji,
        }))}
        estimate={{ storeName: estimate.storeName }}
      />
    </AppShell>
  );
}
