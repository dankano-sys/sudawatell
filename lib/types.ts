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
};

export type CartItem = {
  productId: string;
  storage: string;
  color: string;
  qty: number;
};
