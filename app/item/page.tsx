import { Suspense } from "react";
import ItemClient from "@/components/item-client";

export const metadata = { title: "Product — Sudatell" };

export default function ItemPage() {
  return (
    <Suspense>
      <ItemClient />
    </Suspense>
  );
}
