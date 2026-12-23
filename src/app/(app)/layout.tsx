import type { ReactNode } from "react";
import { DemoStoreProvider } from "@/components/demo-store";
import { Toast } from "@/components/toast";

export default function AppGroupLayout({ children }: { children: ReactNode }) {
  return (
    <DemoStoreProvider>
      {children}
      <Toast />
    </DemoStoreProvider>
  );
}
