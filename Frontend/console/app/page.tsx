import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSupportRequests } from "@/lib/data";

// Overview isn't built yet, so the root opens the first unsolved support request.
export default function Home() {
  return (
    <Suspense fallback={null}>
      <OpenFirstRequest />
    </Suspense>
  );
}

async function OpenFirstRequest() {
  const requests = await getSupportRequests();
  return redirect(requests[0] ? `/support/${requests[0].id}` : "/team");
}
