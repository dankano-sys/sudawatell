import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CartProvider } from "@/components/cart-context";
import { AuthProvider } from "@/components/auth-context";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import CartDrawer from "@/components/cart-drawer";
import WhatsAppChat from "@/components/whatsapp-chat";

// Deploy workflow injects NEXT_PUBLIC_BASE_PATH="/<repo>" for GitHub Pages.
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "Sudatell — Unlocked phones, delivered fast",
  description:
    "Shop the latest unlocked smartphones, certified used phones and accessories from Apple, Samsung, Google, Xiaomi and more. Fast free shipping, 30-day returns and a 1-year warranty.",
  // Web-app friendly: lets "Add to Home Screen" run without browser UI.
  manifest: `${BASE_PATH}/manifest.json`,
  appleWebApp: { capable: true, title: "Sudatell", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#06060a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <CartProvider>
            <div className="flex min-h-screen flex-col">
              <Navbar />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
            <CartDrawer />
            <WhatsAppChat />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
