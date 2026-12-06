import type { Metadata } from "next";
import { StudentLists } from "@/components/admin/StudentLists";

export const metadata: Metadata = { title: "Student lists · SPSEMS" };

/** C7 Admin / Student lists from supervisors ("Student lists" on the overview). */
export default function StudentListsPage() {
  return <StudentLists />;
}
