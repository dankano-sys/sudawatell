import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/components/cart-context";
import { AuthProvider } from "@/components/auth-context";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import CartDrawer from "@/components/cart-drawer";
import WhatsAppChat from "@/components/whatsapp-chat";

export const metadata: Metadata = {
  title: "Sudatell — Unlocked phones, delivered fast",
  description:
    "Shop the latest unlocked smartphones, certified used phones and accessories from Apple, Samsung, Google, Xiaomi and more. Fast free shipping, 30-day returns and a 1-year warranty.",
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
