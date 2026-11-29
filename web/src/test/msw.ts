/**
 * A fake API for component tests (MSW). Tests add handlers with
 * `server.use(...)`; any request without a handler fails the test.
 */
import { setupServer } from "msw/node";

export const server = setupServer();

/** The origin jsdom gives the page, which the API client calls. */
export const API = "http://localhost:3000";
