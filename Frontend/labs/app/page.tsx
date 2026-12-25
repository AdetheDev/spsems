import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/LandingPage";

export const metadata: Metadata = {
  title: "Legend Labs — One Command Deck for Every Product Console",
  description:
    "Run product environments, live analytics, role-scoped governance, and single sign-on console handoff from one calm workspace.",
};

export default function HomePage() {
  return <LandingPage />;
}
