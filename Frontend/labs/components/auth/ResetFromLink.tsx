"use client";

import { useEffect, useSyncExternalStore } from "react";
import { onFragmentChange, parseLinkFragment, readFragment } from "@/lib/reset-link";
import { ResetLinkBroken, ResetPasswordForm } from "./ResetPasswordForm";

/** For links that carry their token after the #, which only the browser can see. */
export function ResetFromLink() {
  const fragment = useSyncExternalStore(onFragmentChange, readFragment, () => null);

  useEffect(() => {
    // Take the token out of the address bar and history.
    if (fragment) window.history.replaceState(null, "", window.location.pathname);
  }, [fragment]);

  if (fragment === null) return null;
  const link = parseLinkFragment(fragment);
  if ("accessToken" in link) {
    return <ResetPasswordForm key={link.accessToken} token={link.accessToken} email={link.email} type="session" />;
  }
  return <ResetLinkBroken expired={link.expired} />;
}
