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
  title: "Legend Labs — Team console",
  description: "Sign in to the Legend Labs team console.",
  appleWebApp: { capable: true, title: "Legend Labs", statusBarStyle: "black-translucent" },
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
      </head>
      <body>
        {children}
        <DeviceNotificationDaemon consoleId="legend-labs" consoleName="Legend Labs" iconPath="/icon.svg" />
      </body>
    </html>
  );
}
