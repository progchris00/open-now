/** Sign-in calls (S1-10): request a code, verify it, who am I, sign out. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { turnstileToken, withTurnstile } from "@/lib/turnstile";

import { api, ApiError, unwrap } from "./client";
import type { components } from "./schema";

export type Account = components["schemas"]["Account"];

/** The signed-in account, or null when nobody is signed in. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async (): Promise<Account | null> => {
      try {
        return await unwrap(api.GET("/api/auth/me"));
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/** Text a sign-in code, with the invisible bot check (S2-02). */
export async function requestCode(mobile: string) {
  const token = await turnstileToken("sign_in");
  return unwrap(
    api.POST("/api/auth/code", {
      body: { mobile },
      params: { header: withTurnstile(token, {}) },
    }),
  );
}

/** UI72: a code was sent to this number moments ago. It still works, so go to
 * the code step with the seconds left; the Resend button counts them down live
 * (instead of a fixed "Wait 42 seconds" line on the number step). */
async function requestOrReuseCode(mobile: string) {
  try {
    return await requestCode(mobile);
  } catch (error) {
    const body = error instanceof ApiError ? (error.body as { code?: string; retry_in_seconds?: number } | null) : null;
    if (error instanceof ApiError && error.status === 429 && body?.code === "resend_too_soon" && body.retry_in_seconds) {
      return { expires_in_seconds: body.retry_in_seconds, resend_in_seconds: body.retry_in_seconds };
    }
    throw error;
  }
}

export function useRequestCode() {
  return useMutation({ mutationFn: requestOrReuseCode });
}

export function useVerifyCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { mobile: string; code: string }) =>
      unwrap(api.POST("/api/auth/verify", { body })),
    onSuccess: (account) => client.setQueryData(["me"], account),
    // UI56: a disabled account: keep the admin's reason for the locked screen.
    onError: (error) => {
      const body = error instanceof ApiError ? (error.body as { code?: string; reason?: string; support_token?: string } | null) : null;
      // UI57: with a short-lived token for customer service.
      if (body?.code === "account_disabled") client.setQueryData(LOCKED_KEY, { reason: body.reason ?? "", token: body.support_token ?? null });
    },
  });
}

const LOCKED_KEY = ["sign-in-locked"];

/** UI56: set when sign-in was refused because the account is disabled. */
export function useLockedSignIn() {
  const client = useQueryClient();
  const locked = useQuery<{ reason: string; token: string | null } | null>({
    queryKey: LOCKED_KEY,
    queryFn: () => null,
    staleTime: Infinity,
    initialData: null,
  });
  return {
    reason: locked.data?.reason ?? null,
    token: locked.data?.token ?? null,
    clear: () => client.setQueryData(LOCKED_KEY, null),
  };
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/auth/logout")),
    onSuccess: () => {
      client.setQueryData(["me"], null);
      void client.invalidateQueries();
    },
  });
}

export type AdminLoginStep = components["schemas"]["AdminLoginStep"];

/** S2-01: an admin's number and password; next comes the code. */
export function useAdminLogin() {
  return useMutation({
    mutationFn: (body: { mobile: string; password: string }) =>
      unwrap(api.POST("/api/admin/login", { body })),
  });
}

/** S2-01: the authenticator code signs the admin in. */
export function useAdminVerify() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST("/api/admin/mfa/verify", { body: { code } })),
    onSuccess: (account) => client.setQueryData(["me"], account),
  });
}


/** A2: a one-time recovery code in place of the authenticator code. */
export function useAdminRecovery() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      unwrap(api.POST("/api/admin/mfa/recovery", { body: { code } })),
    onSuccess: (account) => client.setQueryData(["me"], account),
  });
}
