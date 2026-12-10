import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Analytics from "@/components/Analytics";

const body = Inter({ variable: "--nf-body", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--nf-code", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: "Globalizer Studio",
  description: "Art-direct an interactive WebGL globe and export it as PNG, SVG or a preset.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the embed page sets data-embed-bg on <html> before React loads
    <html lang="en" className={`${body.variable} ${mono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="h-full overflow-hidden">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
