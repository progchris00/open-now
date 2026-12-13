/** Complaints, blocks and inquiries (S4-11, S4-12, S2-18). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { turnstileToken, withTurnstile } from "@/lib/turnstile";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type Complaint = components["schemas"]["Complaint"];
export type AdminComplaint = components["schemas"]["AdminComplaint"];
export type Block = components["schemas"]["Block"];
export type Inquiry = components["schemas"]["Inquiry"];

export function useReportProblem() {
  return useMutation({
    mutationFn: (body: { order: number; type: Complaint["type"]; details: string }) =>
      unwrap(api.POST("/api/complaints", { body: body as Complaint })),
  });
}

export function useReportNotMine() {
  return useMutation({
    mutationFn: (body: { order: number; mobile: string; details: string }) =>
      unwrap(api.POST("/api/complaints/not-mine", { body })),
  });
}

export function useSendInquiry() {
  return useMutation({
    mutationFn: async (body: { shop: number; name: string; mobile: string; message: string }) => {
      const token = await turnstileToken("inquiry");
      return unwrap(
        api.POST("/api/inquiries", {
          body: body as Inquiry,
          params: { header: withTurnstile(token, {}) },
        }),
      );
    },
  });
}

export function useMerchantInquiries() {
  return useQuery({
    queryKey: ["merchant-inquiries"],
    queryFn: () => unwrap(api.GET("/api/merchant/inquiries")),
    refetchInterval: 60_000,
  });
}

export function useAdminComplaints() {
  return useQuery({
    queryKey: ["admin-complaints"],
    queryFn: () => unwrap(api.GET("/api/admin/complaints")),
  });
}

/** UI23-1: the Complaints tiles and Show counts. */
export function useComplaintSummary() {
  return useQuery({
    queryKey: ["admin-complaints", "summary"],
    queryFn: () => unwrap(api.GET("/api/admin/complaints/summary")),
    refetchInterval: 60_000,
  });
}

export function useResolveComplaint() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, resolution, refund = false }: { id: number; resolution: string; refund?: boolean }) =>
      unwrap(
        api.POST("/api/admin/complaints/{id}/resolve", {
          params: { path: { id } },
          // T3: a refund also takes back the order's Balik Suki points.
          body: { resolution, refund },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-complaints"] }),
  });
}

export function useBlocks() {
  return useQuery({
    queryKey: ["admin-blocks"],
    queryFn: () => unwrap(api.GET("/api/admin/blocks")),
  });
}

export function useBlockNumber() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { mobile: string; reason: string }) =>
      unwrap(api.POST("/api/admin/blocks", { body: body as Block })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-blocks"] }),
  });
}

export function useUnblock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(api.POST("/api/admin/blocks/{id}/unblock", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-blocks"] }),
  });
}
