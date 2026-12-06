/** C7: the signed-in person's profile: name, addresses, number, delete. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type SavedAddress = components["schemas"]["Address"];

export function useUpdateName() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => unwrap(api.PATCH("/api/auth/me", { body: { name } })),
    onSuccess: (account) => client.setQueryData(["me"], account),
  });
}

export function useAddresses(enabled = true) {
  return useQuery({
    queryKey: ["addresses"],
    queryFn: () => unwrap(api.GET("/api/me/addresses")),
    enabled,
  });
}

export function useSaveAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<SavedAddress> }) =>
      id
        ? unwrap(api.PATCH("/api/me/addresses/{id}", { params: { path: { id } }, body }))
        : unwrap(api.POST("/api/me/addresses", { body: body as SavedAddress })),
    onSettled: () => client.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useDeleteAddress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.DELETE("/api/me/addresses/{id}", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["addresses"] }),
  });
}

export function useSendNumberCode() {
  return useMutation({
    mutationFn: (mobile: string) =>
      unwrap(api.POST("/api/me/mobile/code", { body: { mobile } })),
  });
}

export function useChangeNumber() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { mobile: string; code: string }) =>
      unwrap(api.POST("/api/me/mobile", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["me"] }),
  });
}

export function useDeleteAccount() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/me/delete", { body: { confirm: "DELETE" } })),
    onSuccess: () => {
      client.setQueryData(["me"], null);
      void client.invalidateQueries();
    },
  });
}
