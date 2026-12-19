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

for (const path of ["/chunks/test.js", "/assets/rustjx-v1-test.css"]) {
  let onError;
  let retry;
  const url = new URL("https://example.org/inicio");
  new Function("window", "location", "sessionStorage", "setTimeout", recoveryScript)(
    { addEventListener(type, fn) { if (type === "error") onError = fn; } },
    { origin: url.origin, href: url.href, replace: href => { retry = href; } },
    { getItem: () => null, setItem() {} },
    () => {},
  );
  const target = path.endsWith(".js")
    ? { tagName: "SCRIPT", src: url.origin + path }
    : { tagName: "LINK", rel: "stylesheet", href: url.origin + path };
  onError({ target });
  if (!retry?.startsWith(url.href + "?__chunk_retry=")) {
    throw new Error(`Chunk recovery did not retry ${path}`);
  }
}

console.log("Chunk recovery script is present and syntactically valid");
