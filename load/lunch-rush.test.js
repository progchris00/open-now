/**
 * S4-14.1: the lunch rush on staging, with k6 (https://k6.io).
 *
 * Each virtual user is one test customer: they browse (areas, the shops of
 * the area, a shop page, a search), place a cash-on-delivery order and poll
 * its status like the order page does. The run passes when 95% of API calls
 * finish under P95_MS (500 ms by default) and none fail.
 *
 * Test accounts only, never real customers: load/run.sh makes them with the
 * guarded `e2e_seed --customers N` command and passes them in:
 *
 *   BASE_URL         the site, e.g. https://staging.openow.online
 *   SHOP_ID          the seeded test shop
 *   AREA_ID          its area
 *   PRODUCT_IDS      "adobo,rice" product ids
 *   SESSIONS         comma-separated customer session keys (one per VU)
 *   PEAK_VUS         customers at the peak (default: all sessions)
 *   P95_MS           the threshold (default 500)
 */
import { check, sleep } from "k6";
import http from "k6/http";
import exec from "k6/execution";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:8080";
const SESSIONS = (__ENV.SESSIONS || "").split(",").filter(Boolean);
const PEAK = Number(__ENV.PEAK_VUS || SESSIONS.length || 1);
const [ADOBO, RICE] = (__ENV.PRODUCT_IDS || "").split(",").map(Number);
const P95_MS = Number(__ENV.P95_MS || 500);

export const options = {
  scenarios: {
    lunch_rush: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "30s", target: Math.ceil(PEAK / 2) },
        { duration: "1m", target: PEAK },
        { duration: "30s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    "http_req_duration{kind:api}": [`p(95)<${P95_MS}`],
    http_req_failed: ["rate==0"],
    checks: ["rate==1"],
  },
};

/** A CSRF token of Django's shape; the cookie and header must match. */
function csrfToken() {
  const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let token = "";
  for (let i = 0; i < 32; i += 1) token += letters[Math.floor(Math.random() * letters.length)];
  return token;
}

const tokens = {};

/** One customer per VU: their session and a CSRF token. */
function customer() {
  const vu = exec.vu.idInTest;
  const session = SESSIONS[(vu - 1) % SESSIONS.length];
  tokens[vu] ??= csrfToken();
  const jar = http.cookieJar();
  jar.set(BASE_URL, "sessionid", session);
  jar.set(BASE_URL, "csrftoken", tokens[vu]);
  return { csrf: tokens[vu] };
}

const api = (name) => ({ tags: { kind: "api", name } });

function browse() {
  const areas = http.get(`${BASE_URL}/api/areas`, api("areas"));
  const shops = http.get(`${BASE_URL}/api/shops?area=${__ENV.AREA_ID}`, api("shops"));
  const shop = http.get(`${BASE_URL}/api/shops/${__ENV.SHOP_ID}`, api("shop"));
  const search = http.get(
    `${BASE_URL}/api/search?area=${__ENV.AREA_ID}&q=pansit`,
    api("search"),
  );
  check(null, {
    "browse answers 200": () =>
      [areas, shops, shop, search].every((reply) => reply.status === 200),
  });
}

function placeOrder(csrf) {
  const reply = http.post(
    `${BASE_URL}/api/orders`,
    JSON.stringify({
      lines: [
        { product_id: ADOBO, quantity: 1 },
        { product_id: RICE, quantity: 3 },
      ],
      name: "Load test",
      barangay: "Poblacion",
      street: "12 Rizal St.",
      landmark: "Blue gate",
      bill: "1000.00",
      senior_pwd: false,
    }),
    {
      ...api("place order"),
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrf,
        "Idempotency-Key": `${exec.vu.idInTest}-${exec.vu.iterationInScenario}-${Date.now()}`,
        Referer: `${BASE_URL}/checkout`,
      },
    },
  );
  check(reply, { "order placed": (r) => r.status === 201 });
  return reply.status === 201 ? reply.json("id") : null;
}

function cancel(orderId, csrf) {
  // Frees the customer's one open order for the next iteration.
  const reply = http.post(
    `${BASE_URL}/api/orders/${orderId}/cancel`,
    JSON.stringify({ reason: "Load test" }),
    {
      ...api("cancel"),
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrf,
        Referer: `${BASE_URL}/orders/${orderId}`,
      },
    },
  );
  check(reply, { "order cancelled": (r) => r.status === 200 });
}

/** Z2 (L1): open the chat with the shop; the screen then polls it. */
function openChat(csrf) {
  const reply = http.post(
    `${BASE_URL}/api/chat/conversations`,
    JSON.stringify({ shop_id: Number(__ENV.SHOP_ID) }),
    {
      ...api("open chat"),
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrf,
        Referer: `${BASE_URL}/shops/${__ENV.SHOP_ID}`,
      },
    },
  );
  check(reply, { "chat opened": (r) => r.status === 200 || r.status === 201 });
  return reply.status < 300 ? reply.json("id") : null;
}

export default function lunchRush() {
  const { csrf } = customer();
  browse();
  sleep(1);

  const orderId = placeOrder(csrf);
  if (orderId === null) return;
  const chatId = openChat(csrf);
  for (let poll = 0; poll < 3; poll += 1) {
    sleep(2);
    const status = http.get(`${BASE_URL}/api/orders/${orderId}`, api("order status"));
    check(status, { "status answers 200": (r) => r.status === 200 });
    // Z2: the bell's count and the open chat poll alongside (N1, L1).
    const count = http.get(`${BASE_URL}/api/notifications/unread-count`, api("unread count"));
    check(count, { "unread count answers 200": (r) => r.status === 200 });
    if (chatId !== null) {
      const thread = http.get(
        `${BASE_URL}/api/chat/conversations/${chatId}/messages?after=0`,
        api("chat poll"),
      );
      check(thread, { "chat poll answers 200": (r) => r.status === 200 });
    }
  }
  cancel(orderId, csrf);
  sleep(1);
}
