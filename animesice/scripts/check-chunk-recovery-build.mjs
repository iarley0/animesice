import { readFileSync } from "node:fs";

const html = readFileSync("dist/head.html", "utf8");
const scripts = [...html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)].map(
  (match) => match[1],
);
const recoveryScript = scripts.find((script) =>
  script.includes("ANIMESICE_CHUNK_RECOVERY_EXHAUSTED"),
);

if (!recoveryScript) {
  throw new Error("Chunk recovery script was not emitted in the document head");
}

// Parsing the emitted HTML catches escaping bugs that TypeScript cannot see.
new Function(recoveryScript);

function createHarness({ path = "/inicio", visibilityState = "visible", initialState = null } = {}) {
  const listeners = new Map();
  const docListeners = new Map();
  const dispatched = [];
  let retry = null;
  let stored = initialState ? JSON.stringify(initialState) : null;
  const url = new URL(`https://example.org${path}`);
  const win = {
    __ANIMESICE_CHUNK_RECOVERY_EXHAUSTED__: false,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      dispatched.push(event.type);
    },
  };
  const doc = {
    visibilityState,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
  };
  new Function("window", "document", "location", "sessionStorage", "setTimeout", recoveryScript)(
    win,
    doc,
    { origin: url.origin, href: url.href, pathname: url.pathname, replace: (href) => { retry = href; } },
    {
      getItem: () => stored,
      setItem: (_k, v) => { stored = v; },
      removeItem: () => { stored = null; },
    },
    () => {},
  );
  return {
    win,
    doc,
    url,
    dispatched,
    getRetry: () => retry,
    emit(type, event = {}) {
      for (const fn of listeners.get(type) ?? []) fn(event);
    },
    emitDoc(type, event = {}) {
      for (const fn of docListeners.get(type) ?? []) fn(event);
    },
  };
}

for (const path of ["/chunks/test.js", "/assets/rustjx-v1-test.css"]) {
  const h = createHarness();
  const target = path.endsWith(".js")
    ? { tagName: "SCRIPT", src: h.url.origin + path }
    : { tagName: "LINK", rel: "stylesheet", href: h.url.origin + path };
  h.emit("error", { target });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error(`Chunk recovery did not retry ${path} in place`);
  }
}

// Attempt 2 on a sub-route must still retry location.href, never redirect to /.
{
  const h = createHarness({
    path: "/inicio",
    initialState: { startedAt: Date.now(), attempts: 1 },
  });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error(`Attempt 2 redirected away from location.href: ${h.getRetry()}`);
  }
}

// Exhaustion sets flag and dispatches event without redirecting.
{
  const h = createHarness({
    path: "/inicio",
    initialState: { startedAt: Date.now(), attempts: 2 },
  });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (h.getRetry() !== null) {
    throw new Error(`Exhausted recovery unexpectedly redirected to ${h.getRetry()}`);
  }
  if (h.win.__ANIMESICE_CHUNK_RECOVERY_EXHAUSTED__ !== true) {
    throw new Error("Exhausted recovery did not set __ANIMESICE_CHUNK_RECOVERY_EXHAUSTED__");
  }
  if (!h.dispatched.includes("animesice:chunk-recovery-exhausted")) {
    throw new Error("Exhausted recovery did not dispatch animesice:chunk-recovery-exhausted");
  }
}

// Ignores errors after pagehide and resumes after pageshow.
{
  const h = createHarness();
  h.emit("pagehide", { persisted: true });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (h.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore errors after pagehide");
  }
  h.emit("pageshow", { persisted: true });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error("Chunk recovery should resume after pageshow");
  }
}

// Ignores errors while document is not visible.
{
  const h = createHarness({ visibilityState: "hidden" });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (h.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore errors while document is hidden");
  }
}

// Ignores errors after beforeunload and resumes when visibilitychange returns to visible.
{
  const h = createHarness();
  h.emit("beforeunload");
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (h.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore errors after beforeunload");
  }
  h.doc.visibilityState = "visible";
  h.emitDoc("visibilitychange");
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error("Chunk recovery should resume after visibilitychange to visible");
  }
}

// Resumes after beforeunload when window regains focus.
{
  const h = createHarness();
  h.emit("beforeunload");
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (h.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore errors after beforeunload");
  }
  h.emit("focus");
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error("Chunk recovery should resume after focus");
  }
}

// Ignores unhandledrejection while hidden or after pagehide.
{
  const hidden = createHarness({ visibilityState: "hidden" });
  hidden.emit("unhandledrejection", { reason: new Error("Failed to fetch dynamically imported module") });
  if (hidden.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore unhandledrejection while hidden");
  }
  const leaving = createHarness();
  leaving.emit("pagehide", { persisted: true });
  leaving.emit("unhandledrejection", { reason: new Error("Failed to fetch dynamically imported module") });
  if (leaving.getRetry() !== null) {
    throw new Error("Chunk recovery should ignore unhandledrejection after pagehide");
  }
}

// Malformed or future state resets cleanly and retries location.href in place.
for (const initialState of [
  { startedAt: "bad", attempts: 99 },
  { startedAt: Date.now() + 60_000, attempts: 2 },
]) {
  const h = createHarness({ path: "/calendario", initialState });
  h.emit("error", { target: { tagName: "SCRIPT", src: h.url.origin + "/chunks/test.js" } });
  if (!h.getRetry()?.startsWith(h.url.href + "?__chunk_retry=")) {
    throw new Error(`Malformed state did not retry in place: ${JSON.stringify(initialState)} -> ${h.getRetry()}`);
  }
}

console.log("Chunk recovery script is present and syntactically valid");
