"use client";

/** Z2 (RA 10173): the privacy notice; retention days come from the server. */
import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/api/client";
import { ErrorState, LoadingState } from "@/components/ui/states";

export function PrivacyNotice() {
  const notice = useQuery({
    queryKey: ["privacy"],
    queryFn: () => unwrap(api.GET("/api/privacy")),
  });
  if (notice.isPending) return <LoadingState />;
  if (notice.isError) {
    return <ErrorState message="The privacy notice could not be loaded." onRetry={() => void notice.refetch()} />;
  }
  return (
    <article className="mx-auto grid w-full max-w-2xl gap-4">
      <h1 className="text-2xl font-bold">Privacy notice</h1>
      {notice.data.sections.map((section) => (
        <section key={section.title} className="grid gap-1">
          <h2 className="font-bold">{section.title}</h2>
          <p>{section.body}</p>
        </section>
      ))}
    </article>
  );
}
