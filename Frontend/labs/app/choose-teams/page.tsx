import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChooseTeams } from "@/components/auth/ChooseTeams";
import { StatusPage } from "@/components/auth/StatusCard";
import { getTeamChoices } from "@/lib/data";

export const metadata: Metadata = { title: "Choose your teams — Legend Labs" };

/** Where new people land first, until they've picked their teams (see the console layout). */
export default function ChooseTeamsPage() {
  return (
    <StatusPage>
      <Suspense fallback={null}>
        <Choices />
      </Suspense>
    </StatusPage>
  );
}

async function Choices() {
  const { chooseTeams, projects } = await getTeamChoices();
  if (!chooseTeams) redirect("/overview");
  return <ChooseTeams projects={projects} />;
}
