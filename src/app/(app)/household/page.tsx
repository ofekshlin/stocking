import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { HouseholdScreen } from "@/components/screens/household-screen";
import { LiveHouseholdScreen } from "@/components/household/live-household-screen";
import { getViewer } from "@/lib/viewer";
import { listLocations } from "@/lib/catalog";
import { dayKey } from "@/lib/dates";
import { calendarItems, customValuesMap, hebrewDate, listBatteries, listChores, listCustomFields, listCustomLists, listEquipment, listMemberOptions, listTasks } from "@/lib/home-management";

export const metadata: Metadata = { title: "משק הבית" };

export default async function HouseholdPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  if (viewer.mode === "demo") {
    return (
      <AppShell title="ניהול משק הבית" subtitle="מטלות חוזרות, משימות, ציוד ומכשירים, סוללות ולוח שנה ביתי" searchPlaceholder="חיפוש מטלה, מכשיר או סוללה...">
        <HouseholdScreen />
      </AppShell>
    );
  }
  const sp = await searchParams;
  const hid = viewer.household.id;
  const today = dayKey(new Date());
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const [members, locs, chores, tasks, equipment, batteries, calendar, lists, fields] = await Promise.all([
    listMemberOptions(hid),
    listLocations(hid),
    listChores(hid),
    listTasks(hid),
    listEquipment(hid),
    listBatteries(hid),
    calendarItems(hid),
    listCustomLists(hid),
    listCustomFields(hid),
  ]);
  const [choreValues, equipValues, taskValues] = await Promise.all([
    customValuesMap(hid, "chore", chores.map((c) => c.id)),
    customValuesMap(hid, "equipment", equipment.map((e) => e.id)),
    customValuesMap(hid, "task", tasks.map((t) => t.id)),
  ]);
  return (
    <AppShell title="ניהול משק הבית" subtitle={viewer.household.name + " · מטלות חוזרות, משימות, ציוד ומכשירים, סוללות ולוח שנה ביתי"} searchPlaceholder="חיפוש מטלה, מכשיר או סוללה...">
      <LiveHouseholdScreen
        members={members}
        locations={locs.map((l) => ({ id: l.id, name: l.name }))}
        chores={chores}
        tasks={tasks}
        equipment={equipment}
        batteries={batteries}
        calendar={calendar.map((c) => ({ ...c, hebrew: hebrewDate(c.day) }))}
        lists={lists.map((l) => ({ id: l.id, name: l.name, description: l.description, items: l.items }))}
        fields={fields.map((f) => ({ id: f.id, entity: f.entity, name: f.name, fieldType: f.fieldType }))}
        customValues={{ chores: Object.fromEntries(choreValues), equipment: Object.fromEntries(equipValues), tasks: Object.fromEntries(taskValues) }}
        month={month}
        today={today}
      />
    </AppShell>
  );
}
