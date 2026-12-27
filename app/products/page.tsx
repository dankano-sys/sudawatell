import { Suspense } from "react";
import ShopClient from "@/components/shop-client";

export const metadata = { title: "Shop phones — Sudatell" };

export default function ProductsPage() {
  return (
    <Suspense>
      <ShopClient />
    </Suspense>
  );
}
