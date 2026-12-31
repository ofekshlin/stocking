import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { HouseholdScreen } from "@/components/screens/household-screen";
import { LiveHouseholdScreen } from "@/components/household/live-household-screen";
import { getViewer } from "@/lib/viewer";
import { listLocations } from "@/lib/catalog";
import { customValuesMap, listBatteries, listCustomFields, listCustomLists, listEquipment } from "@/lib/home-management";

export const metadata: Metadata = { title: "ציוד" };

export default async function HouseholdPage() {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="ציוד" subtitle="ציוד ומכשירים וסוללות" searchPlaceholder="חיפוש מכשיר או סוללה...">
        <HouseholdScreen />
      </AppShell>
    );
  }
  const hid = viewer.household.id;
  const [locs, equipment, batteries, lists, fields] = await Promise.all([
    listLocations(hid),
    listEquipment(hid),
    listBatteries(hid),
    listCustomLists(hid),
    listCustomFields(hid),
  ]);
  const equipValues = await customValuesMap(hid, "equipment", equipment.map((e) => e.id));
  return (
    <AppShell title="ציוד" subtitle={viewer.household.name + " · ציוד ומכשירים וסוללות"} searchPlaceholder="חיפוש מכשיר או סוללה...">
      <LiveHouseholdScreen
        locations={locs.map((l) => ({ id: l.id, name: l.name }))}
        equipment={equipment}
        batteries={batteries}
        lists={lists.map((l) => ({ id: l.id, name: l.name, description: l.description, items: l.items }))}
        fields={fields.map((f) => ({ id: f.id, entity: f.entity, name: f.name, fieldType: f.fieldType }))}
        customValues={{ equipment: Object.fromEntries(equipValues) }}
      />
    </AppShell>
  );
}
