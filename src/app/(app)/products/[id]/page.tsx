import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ProductScreen } from "@/components/screens/product-screen";
import { SAMPLE_PRODUCTS } from "@/lib/sample-data";

export const metadata: Metadata = { title: "פרטי מוצר" };

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const product = SAMPLE_PRODUCTS.find((p) => p.id === id);
  return (
    <AppShell title="פרטי מוצר" subtitle={"מלאי ← " + (product ? product.meta.split(" · ")[1] + " ← " + product.name : "מוצר")} showSearch={false}>
      <ProductScreen id={id} />
    </AppShell>
  );
}
