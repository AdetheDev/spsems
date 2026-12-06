import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminThread } from "@/components/admin/AdminThread";
import { THREADS } from "@/lib/admin";

export const metadata: Metadata = { title: "Message · SPSEMS" };

export function generateStaticParams() {
  return THREADS.map((t) => ({ id: t.id }));
}

/** AP16 Admin / Thread (Prof. Samuel Eze is the written-out sample). */
export default async function AdminThreadPage({ params }: PageProps<"/admin/messages/[id]">) {
  const { id } = await params;
  const thread = THREADS.find((t) => t.id === id);
  if (!thread) notFound();
  return <AdminThread thread={thread} />;
}
