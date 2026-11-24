"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { applyInstitutionTheme, type InstitutionTheme } from "@/lib/auth/theme";

export function Providers({
  children,
  institutionTheme,
}: {
  children: ReactNode;
  institutionTheme: InstitutionTheme;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 2,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  useEffect(() => {
    applyInstitutionTheme(institutionTheme);
  }, [institutionTheme]);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
