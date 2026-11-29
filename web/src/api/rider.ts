/** Rider calls: sign-up, online, offers and the current task (S3-07 to S3-14). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, ApiError, unwrap } from "./client";
import type { components } from "./schema";

export type Rider = components["schemas"]["Rider"];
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
  return useRiderMutation((area: number) =>
    unwrap(api.POST("/api/rider/signup", { body: { area } })),
  );
}

export function useRiderPhoto() {
  return useRiderMutation(({ kind, photo }: { kind: "license" | "selfie"; photo: File }) =>
    unwrap(
      api.POST("/api/rider/photos/{kind}", {
        params: { path: { kind } },
        body: { photo: photo as unknown as string },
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

type Step =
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

export function useTaskStep() {
  return useRiderMutation((input: Step) => {
    const path = { params: { path: { id: input.id } } };
    switch (input.step) {
      case "pickup":
        return unwrap(api.POST("/api/rider/orders/{id}/pickup", path));
      case "delivered":
        return unwrap(api.POST("/api/rider/orders/{id}/delivered", path));
      case "fail":
        return unwrap(
          api.POST("/api/rider/orders/{id}/fail", {
            ...path,
            body: { reason: input.reason, calls: input.calls, waited_minutes: input.waited },
          }),
        );
      case "collect":
        return unwrap(
          api.POST("/api/rider/orders/{id}/collect", {
            ...path,
            body: { amount_received: input.amount },
          }),
        );
    }
  });
}
