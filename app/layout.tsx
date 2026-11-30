import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "SolisGrid One: The Unified AI Operating System for Solar", template: "%s · SolisGrid One" },
  description:
    "The Unified AI Operating System for Solar Distribution, Energy Assets & Customer Operations: wholesale CRM and CPQ, warehouse ERP, C&I fleet telemetry and an AI contact center on one data layer.",
};

export const viewport: Viewport = { themeColor: "#0B3B2D" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable} antialiased`}>
      <body className="min-h-screen bg-alabaster text-ink">
        {children}
        <Toaster position="bottom-left" richColors closeButton toastOptions={{ style: { borderRadius: 10, fontFamily: "var(--font-inter)" } }} />
      </body>
    </html>
  );
}
