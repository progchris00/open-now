/**
 * A fake API for component tests (MSW). Tests add handlers with
 * `server.use(...)`; any request without a handler fails the test.
 */
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

/** The origin jsdom gives the page, which the API client calls. */
export const API = "http://localhost:3000";

// UI13-2: the signed-in shell always asks for rows per page; tests that care override it.
export const server = setupServer(
  http.get(`${API}/api/admin/preferences/tables`, () =>
    HttpResponse.json({ default: 10, sizes: [10, 25, 50, 100], tables: {} }),
  ),
  // UI13-3: the Orders page asks which filters to show.
  http.get(`${API}/api/admin/preferences/orders-filters`, () =>
    HttpResponse.json({ filters: ["date", "status", "area", "payment", "problem"] }),
  ),
);
