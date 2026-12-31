import { existsSync, globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { pageTitle } from "@/lib/pageTitle";

describe("UI75 tab titles", () => {
  it.each([
    ["/", "Openow | Home"],
    ["/shops/12", "Openow | Shop"],
    ["/orders/55", "Openow | Order status"],
    ["/sign-in", "Openow | Sign in"],
    ["/rider", "Openow | Ride"],
    ["/rider/support/chat", "Openow | Customer service"],
    ["/rider/orders/9", "Openow | Order"],
    ["/merchant/products", "Openow | Products"],
    ["/admin", "Openow Admin | Dashboard"],
    ["/admin/riders/3", "Openow Admin | Rider"],
    ["/somewhere/new", "Openow"],
  ])("%s → %s", (path, title) => {
    expect(pageTitle(path)).toBe(title);
  });

  it("every page has a name", () => {
    for (const file of globSync("src/app/**/page.tsx")) {
      const route = "/" + file.replace(/\\/g, "/").replace(/^src\/app\/?/, "").replace(/\/?page\.tsx$/, "").replace(/\([^)]+\)\/?/g, "").replace(/\[[^\]]+\]/g, "1");
      expect(pageTitle(route.replace(/\/$/, "") || "/"), route).not.toBe("Openow");
    }
  });

  it("only one title: pages don't set their own", () => {
    for (const file of globSync("src/app/**/{page,layout}.tsx")) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/title:\s*["{]/);
    }
  });

  it("ships the Openow icon", () => {
    for (const f of ["icon.png", "apple-icon.png", "favicon.ico"]) expect(existsSync(`src/app/${f}`), f).toBe(true);
  });
});
