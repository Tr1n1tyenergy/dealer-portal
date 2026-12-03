import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  contentRoot,
  contentSignature,
  destinationContentReady,
  portalShellPresent,
} from "./loader-content";

type FakeNode = {
  className: string;
  tagName: string;
  textContent: string;
  childElementCount: number;
  innerText: string;
  children: FakeNode[];
  querySelector: (sel: string) => FakeNode | null;
};

function el(
  className: string,
  opts: { tagName?: string; text?: string; children?: FakeNode[]; blPage?: boolean } = {}
): FakeNode {
  const children = [...(opts.children ?? [])];
  if (opts.blPage) {
    children.push(el("bl-page", { tagName: "DIV", text: "Loading" }));
  }
  const node: FakeNode = {
    className,
    tagName: (opts.tagName ?? "DIV").toUpperCase(),
    textContent: opts.text ?? "",
    childElementCount: children.length,
    innerText: opts.text ?? "",
    children,
    querySelector(sel: string) {
      const wanted = sel
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const matchSelf = (n: FakeNode) => {
        for (const part of wanted) {
          if (part.startsWith(".") && n.className.split(/\s+/).includes(part.slice(1))) return true;
          const tag = part.split(/[.#]/)[0]?.toUpperCase();
          if (tag && /^[A-Z][A-Z0-9]*$/.test(tag) && n.tagName === tag) {
            if (part.includes(".")) {
              const cls = part.slice(part.indexOf(".") + 1);
              if (n.className.split(/\s+/).includes(cls)) return true;
            } else {
              return true;
            }
          }
        }
        return false;
      };
      const walk = (n: FakeNode): FakeNode | null => {
        if (matchSelf(n)) return n;
        for (const child of n.children) {
          const hit = walk(child);
          if (hit) return hit;
        }
        return null;
      };
      return walk(node);
    },
  };
  return node;
}

function installDom(root: FakeNode, path: string) {
  const body = el("body", { children: [root] });
  const doc = {
    querySelector(sel: string) {
      return body.querySelector(sel);
    },
  };
  const loc = { pathname: path.split("?")[0] || "/", search: path.includes("?") ? `?${path.split("?")[1]}` : "" };
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
  Object.defineProperty(globalThis, "window", {
    value: { location: loc, history: { replaceState() {} } },
    configurable: true,
  });
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "window");
});

describe("portal shell selection", () => {
  it("prefers staff portal shells and never falls back to login .dl on intelligence routes", () => {
    installDom(
      el("wrap", {
        children: [
          el("dl", { text: "Sign In" }),
          el("sp-main", { tagName: "MAIN", text: "Retail ready" }),
        ],
      }),
      "/intelligence/retail"
    );
    assert.equal(contentRoot()?.className, "sp-main");
    assert.equal(portalShellPresent("/intelligence/retail"), true);
  });

  it("returns null on intelligence destinations when only login markup remains", () => {
    installDom(el("dl", { text: "Sign In to Trinity Staff" }), "/intelligence/retail");
    assert.equal(contentRoot(), null);
    assert.equal(portalShellPresent("/intelligence/retail"), false);
    assert.equal(destinationContentReady("/intelligence/login"), false);
  });

  it("finds dealer/depot content shells", () => {
    installDom(el("dp-content", { text: "Home" }), "/dealer/dashboard");
    assert.equal(contentRoot()?.className, "dp-content");
    assert.equal(portalShellPresent("/dealer/dashboard"), true);
  });
});

describe("destinationContentReady", () => {
  it("stays false while still on the login start URL", () => {
    installDom(el("dl", { text: "Sign In" }), "/intelligence/login");
    assert.equal(destinationContentReady("/intelligence/login"), false);
  });

  it("stays false while a route skeleton (.bl-page) is in the shell", () => {
    installDom(el("sp-main", { tagName: "MAIN", text: "Loading", blPage: true }), "/intelligence/retail");
    assert.equal(contentSignature(), "loading");
    assert.equal(destinationContentReady("/intelligence/login"), false);
  });

  it("is true only after the destination portal shell is ready", () => {
    installDom(
      el("sp-main", { tagName: "MAIN", text: "Retail Orders board", children: [el("h1", { tagName: "H1", text: "Retail" })] }),
      "/intelligence/retail"
    );
    assert.notEqual(contentSignature(), "loading");
    assert.equal(destinationContentReady("/intelligence/login"), true);
  });

  it("allows reload splash when already on a ready dashboard", () => {
    installDom(el("dp-content", { text: "Home dashboard" }), "/dealer/dashboard");
    assert.equal(destinationContentReady("/dealer/dashboard"), true);
  });
});
