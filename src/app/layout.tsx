import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { AuthFragmentHandler } from "@/components/auth/auth-fragment-handler";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "EnervTek Admin", template: "%s · EnervTek Admin" },
  description: "Set up companies, factories, devices and meters on the EnervTek platform.",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/enervtek-mark.png" },
};

export const viewport: Viewport = {
  themeColor: "#12271e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full">
        <Providers>
          <AuthFragmentHandler />
          {children}
        </Providers>
      </body>
    </html>
  );
}
