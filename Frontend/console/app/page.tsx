import { redirect } from "next/navigation";
import { supportRequests } from "@/lib/sample-data";

// Overview isn't built yet, so the root opens the first support request.
export default function Home() {
  redirect(`/support/${supportRequests[0].id}`);
}
