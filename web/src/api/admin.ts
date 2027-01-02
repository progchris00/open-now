/** Admin calls: shop and rider approvals (S3-19), dispatch (S3-10). */
import { rememberServerSettings } from "@/features/admin/settings/catalog";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "./client";
import type { components } from "./schema";

export type AdminShop = components["schemas"]["AdminShop"];
export type ShopStatusChange = components["schemas"]["ShopStatus"];

export function useAdminShops(enabled = true) {
  return useQuery({
    queryKey: ["admin-shops"],
    queryFn: () => unwrap(api.GET("/api/admin/shops")),
    refetchInterval: 30_000,
    enabled,
  });
}

/** The private ID photo URL; the browser sends the admin's session. */
export function idPhotoUrl(shopId: number): string {
  return `/api/admin/shops/${shopId}/id-photo`;
}

export function useApproveShop() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/admin/shops/{id}/approve", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-shops"] }),
  });
}

export function useSetShopStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: ShopStatusChange }) => unwrap(api.POST("/api/admin/shops/{id}/status", { params: { path: { id } }, body })),
    onSettled: (_data, _error, { id }) => {
      void client.invalidateQueries({ queryKey: ["admin-shops"] });
      void client.invalidateQueries({ queryKey: ["admin-shop", id] });
    },
  });
}

export type AdminRider = components["schemas"]["AdminRider"];
export type DispatchRow = components["schemas"]["DispatchRow"];

export function useAdminRiders() {
  return useQuery({
    queryKey: ["admin-riders"],
    queryFn: () => unwrap(api.GET("/api/admin/riders")),
    refetchInterval: 30_000,
  });
}

/** R2: the rider's proof-of-pickup photo (private, admin only). */
export function pickupPhotoUrl(orderId: number): string {
  return `/api/admin/orders/${orderId}/pickup-photo`;
}

export function riderPhotoUrl(riderId: number, kind: "license" | "selfie"): string {
  return `/api/admin/riders/${riderId}/photos/${kind}`;
}

export function useApproveRider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/admin/riders/{id}/approve", { params: { path: { id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-riders"] }),
  });
}

export function useDispatchList() {
  return useQuery({
    queryKey: ["admin-dispatch"],
    queryFn: () => unwrap(api.GET("/api/admin/dispatch")),
    refetchInterval: 15_000,
  });
}

export function useAssignRider() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ order, rider }: { order: number; rider: number }) =>
      unwrap(
        api.POST("/api/admin/orders/{id}/assign", {
          params: { path: { id: order } },
          body: { rider },
        }),
      ),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["admin-dispatch"] });
      // UI31-2: the Dashboard map popup shows the order and its dot.
      void client.invalidateQueries({ queryKey: ["admin-order"] });
      void client.invalidateQueries({ queryKey: ["admin-live-map"] });
    },
  });
}

export type Bill = components["schemas"]["Bill"];

export function useAdminBills(month?: string) {
  return useQuery({
    queryKey: ["admin-bills", month ?? "all"],
    queryFn: () => unwrap(api.GET("/api/admin/bills", { params: { query: month ? { month } : {} } })),
  });
}

/** AD3: every shop's income for a month next to what it owes. */
export type IncomeRow = components["schemas"]["IncomeRow"];

export function useShopIncome(month: string) {
  return useQuery({
    queryKey: ["admin-bills", "income", month],
    queryFn: () => unwrap(api.GET("/api/admin/bills/income", { params: { query: { month } } })),
  });
}

export function useShopIncomeOrders(shopId: number | null, month: string) {
  return useQuery({
    queryKey: ["admin-bills", "income", month, shopId],
    enabled: shopId !== null,
    queryFn: () =>
      unwrap(
        api.GET("/api/admin/bills/income/{shop_id}/orders", {
          params: { path: { shop_id: shopId! }, query: { month } },
        }),
      ),
  });
}

export function useRecordPayment() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: { amount: string; receipt_number: string; coordinator: string } }) =>
      unwrap(api.POST("/api/admin/bills/{id}/payments", { params: { path: { id } }, body })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-bills"] }),
  });
}

export type Dashboard = components["schemas"]["Dashboard"];
export type OrderTimeline = components["schemas"]["OrderTimeline"];

export function useDashboard() {
  return useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => unwrap(api.GET("/api/admin/dashboard")),
    refetchInterval: 30_000,
  });
}

export function useFindOrders(q: string) {
  return useQuery({
    queryKey: ["admin-orders", q],
    queryFn: () => unwrap(api.GET("/api/admin/orders", { params: { query: { q } } })),
  });
}

export function useOrderTimeline(id: number | null) {
  return useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => unwrap(api.GET("/api/admin/orders/{id}", { params: { path: { id: id ?? 0 } } })),
    enabled: id !== null,
  });
}

/** UI15-4: where to look; nothing set means every active area. */
export type ShopsTodayWhere = { area?: number; province?: string; city?: string; barangay?: string };
export function useShopsToday(where: ShopsTodayWhere | number | null = {}) {
  const query = typeof where === "number" ? { area: where } : (where ?? {});
  return useQuery({
    queryKey: ["admin-shops-today", query],
    queryFn: () => unwrap(api.GET("/api/admin/shops-today", { params: { query } })),
    refetchInterval: 60_000,
  });
}

export type ShopToday = components["schemas"]["ShopToday"];

/** UI15-6: the Shops page list (status, search, area or PSGC place). */
export type ShopListQuery = { status?: string; q?: string; area?: number; province?: string; city?: string; barangay?: string };
export function useShopList(query: ShopListQuery) {
  return useQuery({
    queryKey: ["admin-shops", query],
    queryFn: () => unwrap(api.GET("/api/admin/shops", { params: { query: { ...query, area: query.area ? String(query.area) : undefined } } })),
  });
}

export type AdminShopDetail = components["schemas"]["AdminShopDetail"];
export function useAdminShop(id: number) {
  return useQuery({ queryKey: ["admin-shop", id], queryFn: () => unwrap(api.GET("/api/admin/shops/{id}", { params: { path: { id } } })) });
}

export type ShopOverview = components["schemas"]["Overview"];
export function useShopOverview(id: number, periods: string[]) {
  return useQuery({
    queryKey: ["admin-shop-overview", id, periods],
    queryFn: () => unwrap(api.GET("/api/admin/shops/{id}/overview", { params: { path: { id }, query: { periods: periods.join(",") } } })),
    enabled: periods.length > 0,
  });
}

export function useShopProducts(id: number) {
  return useQuery({ queryKey: ["admin-shop-products", id], queryFn: () => unwrap(api.GET("/api/admin/shops/{id}/products", { params: { path: { id } } })) });
}

export function useShopCheckIns(id: number) {
  return useQuery({ queryKey: ["admin-shop-checkins", id], queryFn: () => unwrap(api.GET("/api/admin/shops/{id}/checkins", { params: { path: { id } } })) });
}

export type ShopPagePref = { figures: string[]; periods: string[] };
export function useShopPagePref() {
  return useQuery({
    queryKey: ["admin-shop-page-pref"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/shop-page")) as Promise<ShopPagePref>,
    staleTime: 5 * 60_000,
  });
}

export function useSetShopPagePref() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopPagePref) => unwrap(api.PUT("/api/admin/preferences/shop-page", { body: body as never })) as Promise<ShopPagePref>,
    onSuccess: (data) => client.setQueryData(["admin-shop-page-pref"], data),
  });
}

/** UI23-5: each admin's page views (tiles and what each page opens on). */
export type PageViews = components["schemas"]["PageViews"];
export type PageName = keyof PageViews;

export function usePageViews() {
  return useQuery({ queryKey: ["admin-page-views"], queryFn: () => unwrap(api.GET("/api/admin/preferences/page-views")), staleTime: 60_000 });
}

/** One page's saved view, or undefined while loading (the page uses its defaults meanwhile). */
export function usePageView<P extends PageName>(page: P): PageViews[P] | undefined {
  return usePageViews().data?.[page];
}

/** UI31-6: an admin's saved views (named filter sets) on one page. */
export type SavedViewPage = "shops" | "riders" | "complaints";
export type SavedView = { name: string; query: string };

export function useSavedViews(page: SavedViewPage, enabled = true) {
  return useQuery({
    queryKey: ["admin-saved-views", page],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/saved-views/{page}", { params: { path: { page } } })),
    enabled,
  });
}

export function useSetSavedViews(page: SavedViewPage) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (views: SavedView[]) => unwrap(api.PUT("/api/admin/preferences/saved-views/{page}", { params: { path: { page } }, body: views })),
    onSuccess: (views) => client.setQueryData(["admin-saved-views", page], views),
  });
}

export function useSetPageView() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ page, body }: { page: PageName; body: PageViews[PageName] }) =>
      unwrap(api.PUT("/api/admin/preferences/page-views/{page}", { params: { path: { page } }, body: body as never })) as Promise<PageViews>,
    onSuccess: (data) => client.setQueryData(["admin-page-views"], data),
  });
}

/** UI23-5: the saved tiles, in order (all tiles while loading). */
export function pickTiles<T extends { key: string }>(tiles: T[], saved: readonly string[] | undefined): T[] {
  if (!saved) return tiles;
  const chosen = saved.map((key) => tiles.find((t) => t.key === key)).filter((t): t is T => Boolean(t));
  return chosen.length >= 2 ? chosen : tiles;
}

/** UI15-8: each area's figures for the Areas page. */
export function useAreaStats() {
  return useQuery({ queryKey: ["admin-area-stats"], queryFn: () => unwrap(api.GET("/api/admin/areas/stats")), refetchInterval: 60_000 });
}

/** UI16-6: barangays that didn't match the PSGC list, and fixing one. */
export function usePlacesUnmatched() {
  return useQuery({ queryKey: ["admin-places-unmatched"], queryFn: () => unwrap(api.GET("/api/admin/places/unmatched")) });
}

export function useFixPlace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { kind: "shop" | "address" | "order"; id: number; place: string }) => unwrap(api.POST("/api/admin/places/fix", { body })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-places-unmatched"] }),
  });
}

/** UI16-3: shops at their pins and riders online, for the areas map. */
export function useAreaPins(area: number | null) {
  return useQuery({
    queryKey: ["admin-area-pins", area],
    queryFn: () => unwrap(api.GET("/api/admin/areas/pins", { params: { query: area ? { area } : {} } })),
    refetchInterval: 60_000,
  });
}

/** UI15-7: the Riders page list and one rider's page. */
export function useRiderList(query: ShopListQuery) {
  return useQuery({
    queryKey: ["admin-riders", query],
    queryFn: () => unwrap(api.GET("/api/admin/riders", { params: { query: { ...query, area: query.area ? String(query.area) : undefined } } })),
  });
}

export function useAdminRider(id: number) {
  return useQuery({ queryKey: ["admin-rider", id], queryFn: () => unwrap(api.GET("/api/admin/riders/{id}", { params: { path: { id } } })) });
}

export function useRiderOverview(id: number, periods: string[]) {
  return useQuery({
    queryKey: ["admin-rider-overview", id, periods],
    queryFn: () => unwrap(api.GET("/api/admin/riders/{id}/overview", { params: { path: { id }, query: { periods: periods.join(",") } } })),
    enabled: periods.length > 0,
  });
}

export function useRiderDeliveries(id: number) {
  return useQuery({
    queryKey: ["admin-rider-deliveries", id],
    queryFn: () => unwrap(api.GET("/api/admin/riders/{id}/deliveries", { params: { path: { id } } })),
  });
}

export function useRiderPagePref() {
  return useQuery({
    queryKey: ["admin-rider-page-pref"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/rider-page")) as Promise<ShopPagePref>,
    staleTime: 5 * 60_000,
  });
}

export function useSetRiderPagePref() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopPagePref) => unwrap(api.PUT("/api/admin/preferences/rider-page", { body: body as never })) as Promise<ShopPagePref>,
    onSuccess: (data) => client.setQueryData(["admin-rider-page-pref"], data),
  });
}

/** UI15-5: poke a shop (or several) that hasn't checked in. */
export function usePokeShop() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/admin/shops/{id}/poke", { params: { path: { id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-shops-today"] }),
  });
}

export function usePokeShops() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) => unwrap(api.POST("/api/admin/shops/poke", { body: { ids } })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-shops-today"] }),
  });
}

/** UI15-4: this admin's Today's shops cards, columns and filters. */
export type ShopsTodayPref = { cards: string[]; columns: { key: string; label?: string }[]; filters: string[] };
export function useShopsTodayPref() {
  return useQuery({
    queryKey: ["admin-shops-today-pref"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/shops-today")) as Promise<ShopsTodayPref>,
    staleTime: 5 * 60_000,
  });
}

export function useSetShopsTodayPref() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopsTodayPref) => unwrap(api.PUT("/api/admin/preferences/shops-today", { body: body as never })) as Promise<ShopsTodayPref>,
    onSuccess: (data) => client.setQueryData(["admin-shops-today-pref"], data),
  });
}

export function usePauseArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, paused, reason }: { id: number; paused: boolean; reason: string }) =>
      unwrap(
        api.POST("/api/admin/areas/{id}/pause", {
          params: { path: { id } },
          body: { paused, reason },
        }),
      ),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["areas"] });
      void client.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
  });
}

export type CashCase = components["schemas"]["CashCase"];

export function useCashCases() {
  return useQuery({
    queryKey: ["admin-cash-cases"],
    queryFn: () => unwrap(api.GET("/api/admin/cash-cases")),
  });
}

export function useDecideCashCase() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note, correction }: { id: number; note: string; correction?: { amount: string; from_party: string; to_party: string } }) =>
      unwrap(
        api.POST("/api/admin/cash-cases/{id}", {
          params: { path: { id } },
          body: { note, correction } as never,
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-cash-cases"] }),
  });
}

export type Setting = components["schemas"]["Setting"];
export type AuditEntry = components["schemas"]["AuditLog"];
export type Report = components["schemas"]["Report"];

export function useSettings() {
  return useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const list = await unwrap(api.GET("/api/admin/settings"));
      // UI14-4: the server's labels win in the audit log, activity and search.
      rememberServerSettings(list);
      return list;
    },
  });
}

/** UI14-1: the platform setting groups, in display order (server registry). */
export function useSettingGroups() {
  return useQuery({
    queryKey: ["admin-setting-groups"],
    queryFn: () => unwrap(api.GET("/api/admin/settings/groups")),
    staleTime: 60 * 60_000,
  });
}

export function useUpdateSetting() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) =>
      unwrap(
        api.PATCH("/api/admin/settings/{key}", {
          params: { path: { key } },
          body: { value } as never,
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-settings"] }),
  });
}

/**
 * `live` (UI6-3): the dashboard rail refreshes every 30 s while visible.
 * UI7-4: `group` (a kind of action) and `limit` are asked of the server.
 */
export function useAudit(
  targetId: string,
  live = false,
  extra: { group?: string; limit?: number; q?: string; what?: string[]; start?: string; end?: string; who?: number; targetType?: string } = {},
) {
  const query = {
    ...(extra.targetType ? { target_type: extra.targetType } : {}),
    ...(extra.who ? { who: extra.who } : {}),
    ...(extra.q ? { q: extra.q } : {}),
    ...(extra.what?.length ? { what: extra.what.join(",") } : {}),
    ...(extra.start ? { start: extra.start } : {}),
    ...(extra.end ? { end: extra.end } : {}),
    ...(targetId ? { target_id: targetId } : {}),
    ...(extra.group && extra.group !== "all" ? { group: extra.group as never } : {}),
    ...(extra.limit ? { limit: extra.limit } : {}),
  };
  return useQuery({
    refetchInterval: live ? 30_000 : false,
    refetchIntervalInBackground: false,
    queryKey: ["admin-audit", targetId, query],
    queryFn: () => unwrap(api.GET("/api/admin/audit", { params: { query } })),
  });
}

/** UI30-2: one audit entry by id (for links to entries not loaded). */
export function useAuditEntry(id: number | null) {
  return useQuery({
    queryKey: ["admin-audit", "one", id],
    queryFn: () => unwrap(api.GET("/api/admin/audit", { params: { query: { id: id ?? 0 } } })),
    enabled: id !== null,
  });
}

export function useReport(query: { start: string; end: string; area?: number }) {
  return useQuery({
    queryKey: ["admin-report", query],
    queryFn: () => unwrap(api.GET("/api/admin/reports", { params: { query } })),
  });
}

/** UI23-4: one Reports section's chart data (shape per section; see report_charts.py). */
export type ChartQuery = { start: string; end: string; area?: number; compare?: boolean };

export function useReportCharts(section: string, query: ChartQuery) {
  return useQuery({
    queryKey: ["admin-report-charts", section, query],
    // One retry: a failing section shows its own Retry quickly.
    retry: 1,
    queryFn: () => unwrap(api.GET("/api/admin/reports/charts/{section}", { params: { path: { section }, query } })) as Promise<Record<string, unknown>>,
  });
}

/** A2: recovery codes left, the authenticator and recent sign-ins. */
export type AdminSecurity = components["schemas"]["Security"];
export function useAdminSecurity() {
  return useQuery({
    queryKey: ["admin-security"],
    queryFn: () => unwrap(api.GET("/api/admin/security")),
  });
}

export function useRegenerateCodes() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST("/api/admin/security/recovery-codes", { body: { code } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-security"] }),
  });
}

export function useStartNewAuthenticator() {
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST("/api/admin/security/authenticator", { body: { code } })),
  });
}

export function useConfirmNewAuthenticator() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(api.POST("/api/admin/security/authenticator/confirm", { body: { code } })),
    onSuccess: (summary) => client.setQueryData(["admin-security"], summary),
  });
}

/** A3: service areas (center, radius, barangays). */
export type AdminArea = components["schemas"]["AdminArea"];
export type AreaInput = components["schemas"]["AreaInput"];

export function useAdminAreas() {
  return useQuery({
    queryKey: ["admin-areas"],
    queryFn: () => unwrap(api.GET("/api/admin/areas")),
  });
}

/** UI21: areas grouped by PH region (busiest first; "none" = no region yet). */
export function useAreaRegions() {
  return useQuery({
    queryKey: ["admin-area-regions"],
    queryFn: () => unwrap(api.GET("/api/admin/area-regions")),
  });
}

/** UI21: one region and all its areas. */
export function useAreaRegion(code: string) {
  return useQuery({
    queryKey: ["admin-area-region", code],
    queryFn: () => unwrap(api.GET("/api/admin/area-regions/{code}", { params: { path: { code } } })),
    retry: false,
  });
}

/** AD1: what moving or resizing an area would do, before saving. */
export function useAreaPreview(id: number | undefined, at: { lat: number; lng: number; radius: number } | null) {
  return useQuery({
    queryKey: ["admin-area-preview", id, at],
    enabled: Boolean(id && at),
    queryFn: () =>
      unwrap(
        api.GET("/api/admin/areas/{id}/preview", {
          params: { path: { id: id! }, query: { lat: at!.lat, lng: at!.lng, radius_km: at!.radius } },
        }),
      ),
  });
}

/** AD1: delete an unused area (the server refuses one in use). */
export function useDeleteArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.DELETE("/api/admin/areas/{id}", { params: { path: { id }, query: { confirm: "DELETE" } } })),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["admin-areas"] });
      void client.invalidateQueries({ queryKey: ["areas"] });
    },
  });
}

export function useSaveArea() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<AreaInput> }) =>
      id
        ? unwrap(api.PATCH("/api/admin/areas/{id}", { params: { path: { id } }, body: { confirm: false, ...body } }))
        : unwrap(api.POST("/api/admin/areas", { body: body as AreaInput })),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["admin-areas"] });
      void client.invalidateQueries({ queryKey: ["areas"] });
    },
  });
}

/** A6: a shop's staff (admins add managers and staff by mobile number). */
export type ShopMember = components["schemas"]["Member"];

export function useShopStaff(shopId: number | null) {
  return useQuery({
    queryKey: ["shop-staff", shopId],
    queryFn: () => unwrap(api.GET("/api/admin/shops/{id}/staff", { params: { path: { id: shopId! } } })),
    enabled: shopId !== null,
  });
}

export function useAddStaff(shopId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { mobile: string; name: string; role: "manager" | "staff" }) =>
      unwrap(api.POST("/api/admin/shops/{id}/staff", { params: { path: { id: shopId } }, body })),
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-staff", shopId] }),
  });
}

export function useChangeStaff(shopId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ member, active }: { member: number; active: boolean }) =>
      unwrap(
        api.PATCH("/api/admin/shops/{id}/staff/{member}", {
          params: { path: { id: shopId, member } },
          body: { active },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["shop-staff", shopId] }),
  });
}

/** M6: a shop's documents, reviewed one by one. */
export type AdminShopDocument = components["schemas"]["Document"];
export const adminDocumentUrl = (id: number) => `/api/admin/documents/${id}/file`;

export function useAdminShopDocuments(shopId: number) {
  return useQuery({
    queryKey: ["admin-shop-documents", shopId],
    queryFn: () => unwrap(api.GET("/api/admin/shops/{id}/documents", { params: { path: { id: shopId } } })),
  });
}

export function useReviewDocument(shopId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, reason }: { id: number; approve: boolean; reason?: string }) =>
      unwrap(
        api.POST("/api/admin/documents/{id}/review", {
          params: { path: { id } },
          body: { approve, reason },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-shop-documents", shopId] }),
  });
}

export function useDecideShopName() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve }: { id: number; approve: boolean }) =>
      unwrap(api.POST("/api/admin/shops/{id}/name", { params: { path: { id } }, body: { approve } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-shops"] }),
  });
}

/** P1: payment QRs waiting for approval (account name must match the owner). */
export function adminPaymentQrUrl(id: number): string {
  return `/api/admin/payment-qrs/${id}/file`;
}

export function usePendingPaymentQrs() {
  return useQuery({
    queryKey: ["admin-payment-qrs"],
    queryFn: () => unwrap(api.GET("/api/admin/payment-qrs")),
  });
}

export function useReviewPaymentQr() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, approve, reason }: { id: number; approve: boolean; reason?: string }) =>
      unwrap(
        api.POST("/api/admin/payment-qrs/{id}/review", {
          params: { path: { id } },
          body: { approve, reason: reason ?? "" },
        }),
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-payment-qrs"] }),
  });
}

/** AD2 Cash & payments: lists and day totals, worked out on the server. */
export type MoneyPayment = components["schemas"]["PaymentRow"];
export type MoneyReturn = components["schemas"]["ReturnRow"];
export type MoneyTotals = components["schemas"]["Totals"];

/** UI49: `dates` filters by the day the order was placed (Manila). */
type Dates = { from?: string; to?: string };
const dateQuery = ({ from, to }: Dates = {}) => ({ ...(from ? { from } : {}), ...(to ? { to } : {}) });

export function useMoneyPayments(page: number, q = "", dates: Dates = {}) {
  return useQuery({
    queryKey: ["admin-money", "payments", page, q, dates.from ?? "", dates.to ?? ""],
    queryFn: () => unwrap(api.GET("/api/admin/money/payments", { params: { query: { page, ...(q ? { q } : {}), ...dateQuery(dates) } } })),
  });
}

/** UI22-1: the Cash & payments tiles. */
/** UI25-3: the Orders tiles; refreshed by live order events ("admin-orders"). */
export function useOrdersSummary() {
  return useQuery({
    queryKey: ["admin-orders", "summary"],
    queryFn: () => unwrap(api.GET("/api/admin/orders/summary")),
    refetchInterval: 60_000,
  });
}

export function useMoneySummary() {
  return useQuery({
    queryKey: ["admin-money", "summary"],
    queryFn: () => unwrap(api.GET("/api/admin/money/summary")),
    refetchInterval: 60_000,
  });
}

export function useMoneyReturns(page: number, q = "", dates: Dates = {}) {
  return useQuery({
    queryKey: ["admin-money", "returns", page, q, dates.from ?? "", dates.to ?? ""],
    queryFn: () => unwrap(api.GET("/api/admin/money/returns", { params: { query: { page, ...(q ? { q } : {}), ...dateQuery(dates) } } })),
  });
}

export function useMoneyTotals(date: string) {
  return useQuery({
    queryKey: ["admin-money", "totals", date],
    queryFn: () => unwrap(api.GET("/api/admin/money/totals", { params: { query: { date } } })),
  });
}

/** UI2: waiting work for the sidebar badges and the dashboard tiles. */
export type AdminCounts = components["schemas"]["Counts"];

export function useAdminCounts(enabled = true) {
  return useQuery({
    queryKey: ["admin-counts"],
    enabled,
    queryFn: () => unwrap(api.GET("/api/admin/counts")),
    refetchInterval: 30_000,
  });
}

/** UI2: every review; hide one with a reason. */
export type AdminReview = components["schemas"]["AdminReview"];

/** UI23-2: show = all | low | no_reply | hidden; stars 1-5; q; dates. */
export type ReviewFilters = { show: string; stars: string; q: string; start: string; end: string };

export function useAdminReviews(filters: ReviewFilters, page: number) {
  const query: Record<string, string | number> = { page, show: filters.show };
  for (const key of ["stars", "q", "start", "end"] as const) if (filters[key]) query[key] = filters[key];
  return useQuery({
    queryKey: ["admin-reviews", query],
    queryFn: () => unwrap(api.GET("/api/admin/reviews", { params: { query } })),
    placeholderData: (previous) => previous,
  });
}

/** UI23-2: the Reviews tiles and Show counts. */
export function useReviewSummary() {
  return useQuery({
    queryKey: ["admin-reviews", "summary"],
    queryFn: () => unwrap(api.GET("/api/admin/reviews/summary")),
    refetchInterval: 60_000,
  });
}

export function useHideReview() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      unwrap(api.POST("/api/admin/reviews/{id}/hide", { params: { path: { id } }, body: { reason } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-reviews"] }),
  });
}

/** UI5-1: hold (pause), restore or reject (disable) a rider, with a reason. */
/** UI37-3: text a rider to settle the cash they carry (once every 4 hours). */
export function useRiderSettle() {
  const client = useQueryClient();
  return useMutation({
    // UI37-4: a bulk run sends an Idempotency-Key, so a resent tap texts once.
    mutationFn: (input: number | { id: number; key?: string }) => {
      const { id, key } = typeof input === "number" ? { id: input, key: undefined } : input;
      return unwrap(api.POST("/api/admin/riders/{id}/settle", { params: { path: { id }, ...(key ? { header: { "Idempotency-Key": key } } : {}) } }));
    },
    onSettled: () => void client.invalidateQueries({ queryKey: ["admin-audit"] }),
  });
}

export function useSetRiderStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
      reason,
      hold,
      key,
    }: {
      id: number;
      status: "approved" | "paused" | "disabled";
      reason: string;
      hold?: "30m" | "1h" | "2h" | "eod" | "none";
      /** UI37-4: Idempotency-Key for bulk runs. */
      key?: string;
    }) =>
      unwrap(
        api.POST("/api/admin/riders/{id}/status", {
          params: { path: { id }, ...(key ? { header: { "Idempotency-Key": key } } : {}) },
          body: hold ? { status, reason, hold } : { status, reason },
        }),
      ),
    onSettled: (_data, _error, { id }) => {
      void client.invalidateQueries({ queryKey: ["admin-riders"] });
      void client.invalidateQueries({ queryKey: ["admin-rider", id] });
    },
  });
}

/** UI56 / UI58: pause or disable (with a reason), or restore, a customer's account. */
export function useSetCustomerStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: number; status: "active" | "paused" | "disabled"; reason: string }) =>
      unwrap(api.POST("/api/admin/customers/{id}/status", { params: { path: { id } }, body: { status, reason } })),
    onSettled: () => void client.invalidateQueries({ queryKey: ["admin-order"] }),
  });
}

/** UI5-1: open orders and fresh rider positions; paused while the tab is hidden. */
export type LiveMap = components["schemas"]["LiveMap"];
export function useLiveMap() {
  return useQuery({
    queryKey: ["admin-live-map"],
    queryFn: () => unwrap(api.GET("/api/admin/live-map")),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}

/** UI5-1: one row per day for the report chart. */
export type DailyRow = components["schemas"]["DailyRow"];
export function useDailyReport(query: { start: string; end: string; area?: number }) {
  return useQuery({
    queryKey: ["admin-report-daily", query],
    queryFn: () => unwrap(api.GET("/api/admin/reports/daily", { params: { query } })),
  });
}

export function dailyCsvUrl(query: { start: string; end: string; area?: number }): string {
  const params = new URLSearchParams({ start: query.start, end: query.end });
  if (query.area) params.set("area", String(query.area));
  return `/api/admin/reports/daily.csv?${params}`;
}

/** UI5-3: today's numbers beside the same stretch of last week. */
export type AdminStats = components["schemas"]["AdminStats"];
export function useAdminStats() {
  return useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => unwrap(api.GET("/api/admin/stats")),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

/** UI7-5: riders, customers who ordered and shops over time. */
export type Glance = components["schemas"]["Glance"];
export type GlancePeriod = "hour" | "day" | "week" | "month";
export function useGlance(period: GlancePeriod) {
  return useQuery({
    queryKey: ["admin-glance", period],
    queryFn: () => unwrap(api.GET("/api/admin/glance", { params: { query: { period } } })),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

/** UI7-6: this admin's own choice of dashboard figures and cash panel. */
export type DashboardPreference = components["schemas"]["DashboardPreference"];
export function useDashboardPreference() {
  return useQuery({
    queryKey: ["admin-dashboard-preference"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/dashboard")),
    staleTime: 5 * 60_000,
  });
}

export function useSetDashboardPreference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: DashboardPreference) => unwrap(api.PUT("/api/admin/preferences/dashboard", { body })),
    onSuccess: (data) => client.setQueryData(["admin-dashboard-preference"], data),
  });
}

/** UI8-1: the general admin search, and what it covers for this admin. */
export type SearchGroup = components["schemas"]["SearchGroup"];
export function useAdminSearch(q: string, types: string[]) {
  const server = types.filter((t) => !["page", "setting"].includes(t));
  return useQuery({
    queryKey: ["admin-search", q, server],
    enabled: q.trim().length >= 2 && server.length > 0,
    queryFn: () => unwrap(api.GET("/api/admin/search", { params: { query: { q, types: server.join(",") } } })),
    staleTime: 30_000,
    retry: false,
  });
}

export const ALL_SEARCH_TYPES = ["order", "shop", "rider", "customer", "area", "page", "setting"] as const;
export function useSearchPreference() {
  return useQuery({
    queryKey: ["admin-search-preference"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/search")),
    staleTime: 5 * 60_000,
  });
}

export function useSetSearchPreference() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (types: string[]) => unwrap(api.PUT("/api/admin/preferences/search", { body: { types: types as never } })),
    onSuccess: (data) => client.setQueryData(["admin-search-preference"], data),
  });
}

/** UI8-5: figures this admin built, and their values. */
export type AdminFigure = components["schemas"]["Figure"];
export type FigureValue = components["schemas"]["FigureValue"];
export type FigureSpec = Pick<AdminFigure, "name" | "panel" | "measure" | "filters" | "period" | "compare">;

export function useFigures(enabled = true) {
  return useQuery({
    queryKey: ["admin-figures"],
    queryFn: () => unwrap(api.GET("/api/admin/figures")),
    enabled,
  });
}

export function useFigureValues(enabled: boolean) {
  return useQuery({
    queryKey: ["admin-figure-values"],
    queryFn: () => unwrap(api.GET("/api/admin/figures/values")),
    enabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

export function useCreateFigure() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: FigureSpec) => unwrap(api.POST("/api/admin/figures", { body: body as AdminFigure })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-figures"] });
      void client.invalidateQueries({ queryKey: ["admin-figure-values"] });
    },
  });
}

export function useDeleteFigure() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.DELETE("/api/admin/figures/{id}", { params: { path: { id } } })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-figures"] });
      void client.invalidateQueries({ queryKey: ["admin-figure-values"] });
      void client.invalidateQueries({ queryKey: ["admin-dashboard-preference"] });
    },
  });
}

export function usePreviewFigure(spec: FigureSpec | null) {
  return useQuery({
    queryKey: ["admin-figure-preview", spec],
    enabled: Boolean(spec),
    queryFn: () => unwrap(api.POST("/api/admin/figures/preview", { body: spec as AdminFigure })),
    retry: false,
  });
}

/** UI8-7: signed-in devices, the sign-in history and the password. */
export function useAdminSessions() {
  return useQuery({ queryKey: ["admin-sessions"], queryFn: () => unwrap(api.GET("/api/admin/security/sessions")) });
}

export function useEndSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/admin/security/sessions/{id}/end", { params: { path: { id } } })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-sessions"] }),
  });
}

export function useEndOtherSessions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST("/api/admin/security/sessions/end-others")),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-sessions"] }),
  });
}

export function useSignInHistory(failed: boolean) {
  return useQuery({
    queryKey: ["admin-sign-in-history", failed],
    queryFn: () => unwrap(api.GET("/api/admin/security/history", { params: { query: failed ? { failed: "1" } : {} } })),
  });
}

export function useChangePassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { current: string; new: string; code: string }) => unwrap(api.POST("/api/admin/security/password", { body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-sessions"] }),
  });
}

/** UI8-8: security texts and the admin team. */
export type AdminAlerts = components["schemas"]["Alerts"];
export function useAdminAlerts() {
  return useQuery({ queryKey: ["admin-alerts"], queryFn: () => unwrap(api.GET("/api/admin/security/alerts")) });
}

export function useSetAdminAlerts() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AdminAlerts) => unwrap(api.PUT("/api/admin/security/alerts", { body })),
    onSuccess: (data) => client.setQueryData(["admin-alerts"], data),
  });
}

export function useAdminTeam(all = false) {
  // UI32-2: switched-off admins only when asked for.
  return useQuery({
    queryKey: ["admin-team", all],
    queryFn: () => unwrap(api.GET("/api/admin/team", { params: { query: all ? { all: "1" } : {} } })),
  });
}

/** UI10-3: change one of your figures (only the fields that changed). */
export function useUpdateFigure() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<AdminFigure> }) => unwrap(api.PATCH("/api/admin/figures/{id}", { params: { path: { id } }, body })),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-figures"] });
      void client.invalidateQueries({ queryKey: ["admin-figure-values"] });
    },
  });
}

/** UI10-6: how long orders wait for a rider, per area. */
export function useAreaWaits(period: "today" | "7d") {
  return useQuery({
    queryKey: ["admin-area-waits", period],
    queryFn: () => unwrap(api.GET("/api/admin/area-waits", { params: { query: { period } } })),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}

/** UI10-7: an owner resets another admin's authenticator. */
export type AdminRoleKey = "full" | "support" | "finance" | "operations" | "onboarding" | "trust" | "viewer";
export type AdminRole = { key: AdminRoleKey; label: string; summary: string; caps: string[] };

/** UI33-1: the roles and what each may change (accounts/roles.py). */
export function useAdminRoles() {
  return useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => (await unwrap(api.GET("/api/admin/roles"))) as AdminRole[],
    staleTime: Infinity,
  });
}

/** UI34-2: a Full admin adds an admin; they get a setup link by text. */
export function useAddAdmin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; mobile: string; access: AdminRoleKey }) => unwrap(api.POST("/api/admin/team", { body })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-team"] }),
  });
}

/** UI34-2: a new setup link for an admin who hasn't set up yet. */
export function useResendInvite() {
  return useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/admin/team/{id}/invite", { params: { path: { id } } })),
  });
}

/** UI34-2: switch an admin off (no sign-in, sessions ended) or back on. */
export function useSetAdminStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      unwrap(api.POST("/api/admin/team/{id}/status", { params: { path: { id } }, body: { active } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-team"] }),
  });
}

/** UI35 step 1: check the setup link; who it's for and the app to add (public). */
export function useAdminSetupStart(token: string) {
  return useQuery({
    queryKey: ["admin-setup-start", token],
    queryFn: () => unwrap(api.POST("/api/admin/setup/start", { body: { token } })),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** UI35 step 1, done: a code from the app confirms it (public). */
export function useAdminSetupAuthenticator() {
  return useMutation({
    mutationFn: (body: { token: string; code: string }) => unwrap(api.POST("/api/admin/setup/authenticator", { body })),
  });
}

/** UI34-2 / UI35 step 2: the password; signs them in and returns recovery codes (public). */
export function useAdminSetup() {
  return useMutation({
    mutationFn: (body: { token: string; password: string }) => unwrap(api.POST("/api/admin/setup", { body })),
  });
}

/** UI31-7: a Full admin sets another admin's access. */
export function useSetAdminAccess() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, access }: { id: number; access: AdminRoleKey }) =>
      unwrap(api.POST("/api/admin/team/{id}/access", { params: { path: { id } }, body: { access } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["admin-team"] }),
  });
}

export function useOwnerReset() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: number; reason: string; confirm: string; code: string }) =>
      unwrap(api.POST("/api/admin/team/{id}/reset-authenticator", { params: { path: { id } }, body })),
    onSuccess: () => client.invalidateQueries({ queryKey: ["admin-team"] }),
  });
}

/** UI9-2: the orders list, filtered on the server and paged. */
export type BrowseRow = components["schemas"]["BrowseRow"];
export type OrderFilters = Partial<
  Record<
    | "q"
    | "status"
    | "view"
    | "from"
    | "to"
    | "area"
    | "shop"
    | "payment"
    | "problem"
    | "rider"
    | "discount"
    | "total_min"
    | "total_max"
    | "delivered_from"
    | "delivered_to"
    | "page"
    | "page_size",
    string
  >
>;
export function useBrowseOrders(filters: OrderFilters) {
  const query = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as OrderFilters;
  return useQuery({
    queryKey: ["admin-orders-browse", query],
    queryFn: () => unwrap(api.GET("/api/admin/orders/browse", { params: { query } })),
    // UI13-1: keep the old page on screen while the next one loads.
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}

/** UI11-3: mark a with-rider order delivered without the photo, with a reason. */
export function useMarkDelivered() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      unwrap(api.POST("/api/admin/orders/{id}/mark-delivered", { params: { path: { id } }, body: { reason } })),
    onSuccess: (_, { id }) => {
      void client.invalidateQueries({ queryKey: ["admin-order", id] });
      void client.invalidateQueries({ queryKey: ["admin-orders-browse"] });
    },
  });
}

/** UI13-3: which filters show on the Orders page, in order. */
export function useOrdersFilters() {
  return useQuery({
    queryKey: ["admin-orders-filters"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/orders-filters")),
    staleTime: 5 * 60_000,
  });
}

export function useSetOrdersFilters() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (filters: string[]) => unwrap(api.PUT("/api/admin/preferences/orders-filters", { body: { filters: filters as never } })),
    onSuccess: (data) => client.setQueryData(["admin-orders-filters"], data),
  });
}

/** UI13-2: rows per page (default, sizes offered, per table). */
export type TablesPref = { default: number; sizes: number[]; tables: Record<string, number> };
export function useTablesPref(enabled = true) {
  return useQuery({
    queryKey: ["admin-tables-pref"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/tables")) as Promise<TablesPref>,
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useSetTablesPref() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: TablesPref) => unwrap(api.PUT("/api/admin/preferences/tables", { body: body as never })) as Promise<TablesPref>,
    onSuccess: (data) => client.setQueryData(["admin-tables-pref"], data),
  });
}

/** UI11-5: this admin's orders table columns (order, names). */
export type OrderColumnPref = { key: string; label?: string };
export function useOrdersTable() {
  return useQuery({
    queryKey: ["admin-orders-table"],
    queryFn: () => unwrap(api.GET("/api/admin/preferences/orders-table")),
    staleTime: 5 * 60_000,
  });
}

export function useSetOrdersTable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (columns: OrderColumnPref[]) => unwrap(api.PUT("/api/admin/preferences/orders-table", { body: { columns: columns as never } })),
    onSuccess: (data) => client.setQueryData(["admin-orders-table"], data),
  });
}
