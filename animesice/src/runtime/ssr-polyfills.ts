import "core-js/web/url";
import "core-js/web/url-search-params";

const g = globalThis as Record<string, unknown>;

if (typeof g.console === "undefined") {
  const noop = () => {};
  g.console = {
    log: noop,
    info: noop,
    warn: noop,
    error: noop,
    debug: noop,
    trace: noop,
  };
}

if (typeof g.queueMicrotask !== "function") {
  g.queueMicrotask = (fn: () => void) => {
    Promise.resolve().then(fn);
  };
}

if (typeof g.setTimeout !== "function") {
  let timerId = 0;
  g.setTimeout = () => ++timerId;
  g.clearTimeout = () => {};
}

if (typeof g.performance === "undefined") {
  g.performance = {
    now: () => Date.now(),
  };
}

if (typeof g.requestAnimationFrame !== "function") {
  let rafId = 0;
  g.requestAnimationFrame = () => ++rafId;
  g.cancelAnimationFrame = () => {};
}

if (typeof g.TextEncoder === "undefined") {
  g.TextEncoder = class TextEncoder {
    encode(input = "") {
      const str = String(input);
      const out: number[] = [];
      for (let i = 0; i < str.length; i++) {
        let code = str.charCodeAt(i);
        if (code < 0x80) out.push(code);
        else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
          const next = str.charCodeAt(++i);
          code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
          out.push(
            0xf0 | (code >> 18),
            0x80 | ((code >> 12) & 0x3f),
            0x80 | ((code >> 6) & 0x3f),
            0x80 | (code & 0x3f),
          );
        } else {
          out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
      }
      return new Uint8Array(out);
    }
  };
}
