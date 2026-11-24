import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { defaultInstitutionTheme } from "@/lib/auth/theme";

export const metadata: Metadata = {
  title: {
    default: "SPSEMS",
    template: "%s | SPSEMS",
  },
  description:
    "Smart Project Supervision and Evaluation Management System for final-year projects.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <Providers institutionTheme={defaultInstitutionTheme}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
