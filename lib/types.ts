export type Product = {
  id: string;
  slug: string;
  brand: string;
  name: string;
  tagline: string;
  price: number;
  oldPrice?: number;
  badge?: "New" | "Deal" | "Flagship" | "Used";
  rating: number;
  reviews: number;
  stock: number;
  storage: string[];
  /** Optional admin-set price per storage option (₦), keyed by the storage
   *  label ("256GB"). Absent / 0 → automatic storage-size pricing. */
  storagePrices?: Record<string, number>;
  colors: { name: string; hex: string }[];
  image: string;
  specs?: {
    display: string;
    chip: string;
    camera: string;
    battery: string;
    os: string;
    weight: string;
  };
  description: string;
  highlights: string[];
  featured?: boolean;
  isNew?: boolean;
  category?: "phone" | "accessory";
  condition?: "New" | "Used";
  grade?: "Excellent" | "Good";
  /** Extra product photos (first one is the main image; mirrors `image`). */
  images?: string[];
  /** Homepage sections this product appears in: hero | featured | deal | new | accessories | used */
  sections?: string[];
  /** "catalog" = built into the site bundle, "db" = managed from the admin dashboard */
  source?: "catalog" | "db";
  /** Supabase row id when source === "db" (admin inventory management) */
  dbId?: string;
  /** Admin can hide a DB product without deleting it */
  active?: boolean;
};

export type CartItem = {
  productId: string;
  storage: string;
  color: string;
  qty: number;
};
