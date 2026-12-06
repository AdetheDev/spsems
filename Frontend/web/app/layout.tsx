import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { APPEARANCE_BOOT } from "@/lib/appearance";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "SPSEMS",
  description: "The department project office for final-year projects.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        {/* Saved light/dark and colour scheme (Appearance), applied before first paint */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
