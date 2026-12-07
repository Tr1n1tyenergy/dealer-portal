import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { destinationLabel, loaderFor, markSplashPending, portalKey, preparingMessage, routeKey, takeSplash } from "./loader-routes";

describe("which loader a navigation shows", () => {
  it("knows the portal or module a path belongs to", () => {
    assert.equal(portalKey("/intelligence/dashboard"), "intelligence/dashboard");
    assert.equal(portalKey("/intelligence/retail/orders/abc"), "intelligence/retail");
    assert.equal(portalKey("/intelligence/note-taker/x/notes"), "intelligence/note-taker");
    assert.equal(portalKey("/dealer/orders"), "dealer");
    assert.equal(portalKey("/depot/dashboard"), "depot");
    assert.equal(portalKey("/"), "");
  });

  it("shows the portal orbit only when the portal or module changes", () => {
    assert.equal(loaderFor("/intelligence/dashboard", "/intelligence/retail"), "portal");
    assert.equal(loaderFor("/intelligence/retail/orders", "/intelligence/note-taker"), "portal");
    assert.equal(loaderFor("/dealer/dashboard", "/depot/dashboard"), "portal");
    assert.equal(loaderFor("/access", "/intelligence/retail"), "portal");
    assert.equal(loaderFor("/intelligence/retail/orders", "/intelligence/retail/analytics"), "page");
    assert.equal(loaderFor("/dealer/dashboard", "/dealer/orders?tab=open"), "page");
    assert.equal(loaderFor("/intelligence/retail", "/intelligence/retail?tab=x"), "page");
  });

  it("names where you are going", () => {
    assert.equal(destinationLabel("/intelligence/retail"), "Retail");
    assert.equal(destinationLabel("/intelligence/retail/orders/abc"), "Orders");
    assert.equal(destinationLabel("/intelligence/retail/stock-reporting"), "Stock Reporting");
    assert.equal(destinationLabel("/intelligence/note-taker"), "Note Taker");
    assert.equal(destinationLabel("/intelligence/dashboard"), "your modules");
    assert.equal(destinationLabel("/dealer/dashboard"), "Home");
    assert.equal(destinationLabel("/dealer/messages"), "Messages");
    assert.equal(destinationLabel("/depot/dashboard"), "Depot Board");
    assert.equal(destinationLabel("/somewhere/odd-thing"), "the page");
  });

  it("calls the staff Retail start page Home inside Retail, as the menu does, and Retail when opening it", () => {
    assert.equal(destinationLabel("/intelligence/retail", "page"), "Home");
    assert.equal(destinationLabel("/intelligence/retail?tab=x", "page"), "Home");
    assert.equal(destinationLabel("/intelligence/retail", "portal"), "Retail");
    assert.equal(destinationLabel("/intelligence/retail/orders", "page"), "Orders");
  });

  it("writes sentence-case preparing messages for the page skeleton", () => {
    assert.equal(preparingMessage("/intelligence/retail", "page"), "Preparing your dashboard...");
    assert.equal(preparingMessage("/dealer/dashboard", "page"), "Preparing your dashboard...");
    assert.equal(preparingMessage("Orders"), "Preparing your orders...");
    assert.equal(preparingMessage("Support"), "Preparing your support centre...");
    assert.equal(preparingMessage("Users"), "Preparing user management...");
    assert.equal(preparingMessage("Stock Reporting"), "Preparing your stock reports...");
    assert.equal(preparingMessage("/dealer/support", "page"), "Preparing your support centre...");
  });
});

describe("route keys", () => {
  it("match the same view regardless of trailing slash, hash, query order or the _rsc cache buster", () => {
    assert.equal(routeKey("/dealer/orders/"), "/dealer/orders");
    assert.equal(routeKey("/dealer/orders?b=2&a=1#top"), "/dealer/orders?a=1&b=2");
    assert.equal(routeKey("/intelligence/retail/orders?stage=depot&_rsc=abc"), "/intelligence/retail/orders?stage=depot");
    assert.equal(routeKey("/"), "/");
  });
});

describe("sign-in splash flag", () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };

  it("shows once per sign-in", () => {
    const s = store();
    assert.equal(takeSplash(s), false);
    markSplashPending(s);
    assert.equal(takeSplash(s), true);
    assert.equal(takeSplash(s), false);
  });

  it("never throws when storage is blocked", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    assert.doesNotThrow(() => markSplashPending(blocked));
    assert.equal(takeSplash(blocked), false);
  });
});
