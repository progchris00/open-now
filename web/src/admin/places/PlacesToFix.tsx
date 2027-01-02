"use client";

/**
 * UI16-6 Places to fix: shops, saved addresses and orders whose barangay
 * didn't match the official PSGC list (e.g. "Andagao"). Each row shows the
 * closest match ("Andagaw, Kalibo, Aklan?") with Fix; Fix all suggested asks
 * first. Rows with no close match are fixed where they live (the shop's
 * profile, the customer's address).
 */
import { useFixPlace, usePlacesUnmatched } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { PageHeader } from "../ui/page-header";
import { EmptyState, ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { useCan } from "../shell/useRole";

const KIND: Record<string, string> = { shop: "Shop", address: "Saved address", order: "Order" };

export function PlacesToFix() {
  const rows = usePlacesUnmatched();
  const fix = useFixPlace();
  const canChange = useCan("operations");
  const confirm = useAdminConfirm();
  const toast = useToast();
  if (rows.isPending) return <Skeleton label="Loading places to fix" lines={6} />;
  if (rows.isError) return <ErrorState message="Places to fix could not be loaded." onRetry={() => void rows.refetch()} />;
  const suggested = rows.data.filter((r) => r.suggestion);
  const fixAll = async () => {
    const answer = await confirm({
      title: `Fix ${suggested.length} ${suggested.length === 1 ? "place" : "places"} with its suggestion?`,
      body: "Each one takes the suggested barangay. You can change any of them later.",
      confirmLabel: "Fix all",
    });
    if (!answer.ok) return;
    let done = 0;
    for (const r of suggested) {
      try {
        await fix.mutateAsync({ kind: r.kind, id: r.id, place: r.suggestion!.code });
        done += 1;
      } catch {
        // counted below
      }
    }
    toast(`Fixed ${done} of ${suggested.length}.`);
  };
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Places to fix"
        description="Barangays typed before the official Philippine list was added, which didn't match it. Fix them so every place filter is complete."
        actions={
          suggested.length > 0 &&
          canChange && (
            <Button onClick={() => void fixAll()} disabled={fix.isPending} busy={fix.isPending}>
              Fix all suggested ({suggested.length})
            </Button>
          )
        }
      />
      {rows.data.length === 0 ? (
        <EmptyState title="Every place matches the official list." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ad-line bg-ad-surface max-sm:overflow-visible">
          <table className="w-full text-[15px] max-sm:block">
            <caption className="sr-only">Places to fix</caption>
            <thead className="bg-ad-raised text-left text-sm text-ad-muted max-sm:sr-only">
              <tr>
                {["What", "Typed as", "Suggestion"].map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">Fix</span>
                </th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {rows.data.map((r) => (
                <tr
                  key={`${r.kind}-${r.id}`}
                  aria-label={r.name}
                  className="border-t border-ad-line max-sm:grid max-sm:gap-1 max-sm:p-3 max-sm:first:border-t-0"
                >
                  <td className="px-3 py-2.5 max-sm:block max-sm:p-0">
                    <span className="grid">
                      <span className="font-semibold">{r.name}</span>
                      <span className="text-xs text-ad-muted">
                        {KIND[r.kind]}
                        {r.area ? `, ${r.area}` : ""}
                      </span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 max-sm:block max-sm:p-0">
                    <span className="text-sm text-ad-muted sm:sr-only">Typed as </span>“{r.barangay}”
                  </td>
                  <td className="px-3 py-2.5 max-sm:block max-sm:p-0">
                    <span className="text-sm text-ad-muted sm:sr-only">Suggestion: </span>
                    {r.suggestion ? `${r.suggestion.label}?` : <span className="text-ad-muted">No close match</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right max-sm:block max-sm:p-0 max-sm:pt-1 max-sm:text-left">
                    {r.suggestion && canChange && (
                      <Button
                        size="sm"
                        variant="secondary"
                        aria-label={`Fix ${r.name}`}
                        disabled={fix.isPending}
                        busy={fix.isPending}
                        onClick={() =>
                          fix.mutate(
                            { kind: r.kind, id: r.id, place: r.suggestion!.code },
                            {
                              onSuccess: () => toast(`${r.name}: ${r.suggestion!.label}`),
                              onError: (error) => toast(errorMessage(error, "It could not be fixed.")),
                            },
                          )
                        }
                      >
                        Fix
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
