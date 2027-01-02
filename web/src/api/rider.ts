/** Rider calls: sign-up, online, offers and the current task (S3-07 to S3-14). */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";

import { compressImage } from "@/lib/compress-image";
import { createOfflineQueue } from "@/lib/offline-queue";

import { api, ApiError, unwrap } from "./client";
import type { components } from "./schema";

/** UI56: GET /api/rider/me adds status_reason (RiderMe); other calls return Rider. */
export type Rider = components["schemas"]["Rider"] & Partial<Pick<components["schemas"]["RiderMe"], "status_reason" | "paused_until">>;
export type Offer = components["schemas"]["Offer"];
export type Task = components["schemas"]["Task"];

/** The rider's record; null when the person is not a rider (403/404). */
export function useRiderMe() {
  return useQuery({
    queryKey: ["rider-me"],
    queryFn: async (): Promise<Rider | null> => {
      try {
        return await unwrap(api.GET("/api/rider/me"));
      } catch (error) {
        if (error instanceof ApiError && [403, 404].includes(error.status)) return null;
        throw error;
      }
    },
  });
}

function useRiderMutation<T>(call: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["rider-me"] });
      void client.invalidateQueries({ queryKey: ["rider-offer"] });
      void client.invalidateQueries({ queryKey: ["rider-task"] });
      void client.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useRiderSignUp() {
  return useRiderMutation(({ area, name }: { area: number; name: string }) =>
    unwrap(api.POST("/api/rider/signup", { body: { area, name } })),
  );
}

/** UI78: remove the license or selfie (an approved account goes back to review). */
export function useDeleteRiderPhoto() {
  return useRiderMutation(({ kind }: { kind: "license" | "selfie" }) => unwrap(api.DELETE("/api/rider/photos/{kind}", { params: { path: { kind } } })));
}

/** UI78: the rider's own photo (same origin, the session cookie, never cached). */
export function ownPhotoUrl(kind: "license" | "selfie"): string {
  return `/api/rider/photos/${kind}`;
}

export function useRiderPhoto() {
  return useRiderMutation(async ({ kind, photo }: { kind: "license" | "selfie"; photo: File }) =>
    unwrap(
      api.POST("/api/rider/photos/{kind}", {
        params: { path: { kind } },
        body: { photo: (await compressImage(photo, kind === "selfie" ? "selfie" : "document")) as unknown as string },
        bodySerializer: (body) => {
          const form = new FormData();
          form.append("photo", body.photo as unknown as Blob);
          return form;
        },
      }),
    ),
  );
}

export function useOrientationDone() {
  return useRiderMutation(() => unwrap(api.POST("/api/rider/orientation")));
}

/** UI87-5/6: send the finished sign-up to Openow for review (once). */
export function useSubmitSignUp() {
  return useRiderMutation(() => unwrap(api.POST("/api/rider/submit")));
}

export function useGoOnline() {
  return useRiderMutation((cash: string) =>
    unwrap(api.POST("/api/rider/online", { body: { cash_on_hand: cash } })),
  );
}

export function useGoOffline() {
  return useRiderMutation(() => unwrap(api.POST("/api/rider/offline")));
}

export function useCurrentOffer(enabled: boolean) {
  return useQuery({
    queryKey: ["rider-offer"],
    queryFn: () => unwrap(api.GET("/api/rider/offer")),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useAnswerOffer() {
  return useRiderMutation(({ id, accept }: { id: number; accept: boolean }) =>
    accept
      ? unwrap(api.POST("/api/rider/offers/{id}/accept", { params: { path: { id } } }))
      : unwrap(api.POST("/api/rider/offers/{id}/decline", { params: { path: { id } } })),
  );
}

export function useRiderTask() {
  return useQuery({
    queryKey: ["rider-task"],
    queryFn: () => unwrap(api.GET("/api/rider/task")),
    refetchInterval: 10_000,
  });
}

export type Step =
  | { id: number; step: "pickup" }
  | { id: number; step: "delivered" }
  | { id: number; step: "collect"; amount: string }
  | {
      id: number;
      step: "fail";
      reason: "unreachable" | "refused" | "short";
      calls: number;
      waited: number;
    };

/** Send one task step with its Idempotency-Key (S4-03.2). */
export function sendStep(input: Step, key: string): Promise<unknown> {
  const params = { path: { id: input.id }, header: { "Idempotency-Key": key } };
  switch (input.step) {
    case "pickup":
      return unwrap(api.POST("/api/rider/orders/{id}/pickup", { params }));
    case "delivered":
      return unwrap(api.POST("/api/rider/orders/{id}/delivered", { params }));
    case "fail":
      return unwrap(
        api.POST("/api/rider/orders/{id}/fail", {
          params,
          body: { reason: input.reason, calls: input.calls, waited_minutes: input.waited },
        }),
      );
    case "collect":
      return unwrap(
        api.POST("/api/rider/orders/{id}/collect", {
          params,
          body: { amount_received: input.amount },
        }),
      );
  }
}

/** Taps saved on the phone while there is no signal (S4-03.1). */
export const riderQueue = createOfflineQueue<Step>({ name: "rider-steps", send: sendStep });

export function useTaskStep() {
  return useRiderMutation((input: Step) => riderQueue.run(input));
}

/** The saved taps; sends them when the signal comes back. */
export function useRiderQueue() {
  const client = useQueryClient();
  const pending = useSyncExternalStore(riderQueue.subscribe, snapshot, () => EMPTY);
  useEffect(() => {
    const send = () =>
      void riderQueue.flush().then(() => client.invalidateQueries({ queryKey: ["rider-task"] }));
    send();
    window.addEventListener("online", send);
    const timer = setInterval(send, 30_000);
    return () => {
      window.removeEventListener("online", send);
      clearInterval(timer);
    };
  }, [client]);
  return pending;
}

const EMPTY: never[] = [];
let lastRaw = "";
let lastList: ReturnType<typeof riderQueue.pending> = EMPTY;

/** A stable snapshot for useSyncExternalStore: same list until it changes. */
function snapshot() {
  const list = riderQueue.pending();
  const raw = JSON.stringify(list);
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastList = list.length ? list : EMPTY;
  }
  return lastList;
}


/** R2: the proof-of-pickup photo, after the shop confirms the cash. */
/** UI11-3: the photo of the package at the door, before Delivered. */
export function useDeliveryPhoto() {
  const client = useQueryClient();
  return useRiderMutation(async ({ id, photo }: { id: number; photo: File }) => {
    const done = await unwrap(
      api.POST("/api/rider/orders/{id}/delivery-photo", {
        params: { path: { id } },
        body: { photo: (await compressImage(photo, "proof")) as unknown as string },
        bodySerializer: (body) => {
          const form = new FormData();
          form.append("photo", body.photo as unknown as Blob);
          return form;
        },
      }),
    );
    void client.invalidateQueries({ queryKey: ["rider-task"] });
    return done;
  });
}

export function usePickupPhoto() {
  return useRiderMutation(async ({ id, photo }: { id: number; photo: File }) =>
    unwrap(
      api.POST("/api/rider/orders/{id}/pickup-photo", {
        params: { path: { id } },
        body: { photo: (await compressImage(photo, "proof")) as unknown as string },
        bodySerializer: (body) => {
          const form = new FormData();
          form.append("photo", body.photo as unknown as Blob);
          return form;
        },
      }),
    ),
  );
}


/** R3: the rider's own earnings (today, this week, this month). */
export function useRiderEarnings() {
  return useQuery({
    queryKey: ["rider-earnings"],
    queryFn: () => unwrap(api.GET("/api/rider/earnings")),
  });
}

/** RD1: the road to the shop or the customer, from our own router. */
export type RiderRoute = components["schemas"]["Route"];

export function useRiderRoute(
  orderId: number,
  to: "shop" | "customer",
  from: { latitude: number; longitude: number } | null,
  enabled = true,
) {
  return useQuery({
    enabled,
    queryKey: ["rider-route", orderId, to, from?.latitude, from?.longitude],
    queryFn: () =>
      unwrap(
        api.GET("/api/rider/orders/{id}/route", {
          params: {
            path: { id: orderId },
            query: { to, ...(from ? { lat: from.latitude, lng: from.longitude } : {}) },
          },
        }),
      ),
    staleTime: 60_000,
    retry: 1,
  });
}

/** UI39-4: the rider's own finished orders, filtered on the server. */
export type HistoryFilter = { status?: "delivered" | "returned"; start?: string; end?: string; payment?: "cash" | "online"; q?: string };

export function useRiderOrders(filter: HistoryFilter) {
  return useInfiniteQuery({
    queryKey: ["rider-orders", filter],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET("/api/rider/orders", { params: { query: { ...filter, ...(pageParam ? { before: pageParam } : {}) } } })),
    getNextPageParam: (page) => page.next_before ?? undefined,
  });
}

export function useRiderOrder(id: number) {
  return useQuery({
    queryKey: ["rider-order", id],
    queryFn: () => unwrap(api.GET("/api/rider/orders/{id}", { params: { path: { id } } })),
    enabled: id > 0,
  });
}
