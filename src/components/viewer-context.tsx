"use client";

import { createContext, useContext, type ReactNode } from "react";

export interface ViewerInfo {
  householdName: string;
  memberCount: number;
  userName: string;
  role: "admin" | "member";
  /** Active (not hidden) alerts in the notification center, shown on the sidebar badge. */
  alertCount: number;
  /** Unchecked shopping list items, shown on the shopping navigation badge. */
  shoppingCount: number;
}

const Ctx = createContext<ViewerInfo>({ householdName: "", memberCount: 0, userName: "", role: "member", alertCount: 0, shoppingCount: 0 });

export function ViewerProvider({ value, children }: { value: ViewerInfo; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useViewer = () => useContext(Ctx);
