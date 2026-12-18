import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "SPSEMS Console",
  description: "The SPSEMS team console.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Page views and errors for the SPSEMS project in Labs. The live site only. */}
        {process.env.VERCEL_ENV === "production" ? (
          <script
            defer
            src="https://legend-labs.vercel.app/track.js"
            data-endpoint="https://legend-labs.vercel.app/api/hooks/site/ll_8EBRZH5qGQG50u28"
          />
        ) : null}
      </head>
      <body>{children}</body>
    </html>
  );
}
