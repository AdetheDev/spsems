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
            ? "What each person is working on. Give your team tasks, and approve the ones they add. Changes save when you leave a cell."
            : "Everything being worked on, with your own tasks marked. Tasks you add wait for your lead to approve them. Changes save when you leave a cell."
        }
      />
      <TaskSheet data={data} />
    </div>
  );
}
