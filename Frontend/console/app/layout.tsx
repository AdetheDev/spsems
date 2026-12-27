import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Mono, Instrument_Sans, Space_Grotesk } from "next/font/google";
import { DeviceNotificationDaemon } from "@/components/notifications/DeviceNotificationDaemon";
import { DEFAULT_FONT, DEFAULT_PALETTE, DEFAULT_THEME, THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const instrument = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const ibmMono = IBM_Plex_Mono({
  variable: "--font-ibm-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  applicationName: "SPSEMS Console",
  title: "SPSEMS Console",
  description: "The SPSEMS operations console.",
  appleWebApp: { capable: true, title: "SPSEMS Console", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1efe8" },
    { media: "(prefers-color-scheme: dark)", color: "#11100e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      data-palette={DEFAULT_PALETTE}
      data-font={DEFAULT_FONT}
      className={`${instrument.variable} ${fraunces.variable} ${spaceGrotesk.variable} ${ibmMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Page views and errors for SPSEMS in Labs. Configured via env vars, never hardcoded. */}
        {process.env.VERCEL_ENV === "production" && process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT ? (
          <script
            defer
            src={process.env.NEXT_PUBLIC_ANALYTICS_SCRIPT_URL ?? "https://legend-labs.vercel.app/track.js"}
            data-endpoint={process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT}
          />
        ) : null}
      </head>
      <body>
        {children}
        <DeviceNotificationDaemon consoleId="spsems-console" consoleName="SPSEMS Console" iconPath="/icon.svg" />
      </body>
    </html>
  );
}
