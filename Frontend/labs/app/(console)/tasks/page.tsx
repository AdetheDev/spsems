import type { Metadata } from "next";
import { Suspense } from "react";
import ui from "@/components/console/console.module.css";
import { PageHeader } from "@/components/console/PageHeader";
import { TaskSheet } from "@/components/tasks/TaskSheet";
import { getTasks } from "@/lib/data";

export const metadata: Metadata = { title: "Tasks — Legend Labs" };

export default function TasksPage() {
  return (
    <Suspense fallback={null}>
      <Tasks />
    </Suspense>
  );
}

async function Tasks() {
  const data = await getTasks();
  return (
    <div className={ui.page}>
      <PageHeader
        title="Tasks"
        subtitle={
          data.isLead
            ? "What each person is working on. Assign tasks to anyone, and approve the ones people add. Changes save when you leave a cell."
            : "What each person is working on. Tasks you add wait for a lead to approve them. Changes save when you leave a cell."
        }
      />
      <TaskSheet data={data} />
    </div>
  );
}
