// Builds the RustJX server/client bundles, styles, route table and head for AnimesIce.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";

const root = resolve(".");
const requireApp = createRequire(join(root, "package.json"));
const esbuild = requireApp("esbuild");
const postcss = requireApp("postcss");
const tailwind = requireApp("@tailwindcss/postcss");
const reactDom = dirname(requireApp.resolve("react-dom/package.json"));
const reactDir = dirname(requireApp.resolve("react/package.json"));
const dist = join(root, "dist");
const chunksDir = join(dist, "chunks");

function env(name, fallback) {
  const short = name.replace(/^PUBLIC_/, "");
  const value = process.env[name] ?? process.env[`NEXT_PUBLIC_${short}`] ?? process.env[`NEXT_PUBLIC_${name}`];
  return value === undefined || value === "" ? fallback : value;
}

const siteUrl = env("PUBLIC_SITE_URL", "https://animesice.app");
const apiUrl = env("PUBLIC_API_URL", "https://api.animesice.app/api");
const assetUrl = env("PUBLIC_ASSET_URL", "https://animesice.vercel.app");
const adsenseClient = env("PUBLIC_ADSENSE_CLIENT", "ca-pub-2885915887212760");
const adsenseSlot = env("PUBLIC_ADSENSE_SLOT", "");
const monetagZone = env("PUBLIC_MONETAG_ZONE", "12367722");
const turnstileKey = env("PUBLIC_TURNSTILE_SITEKEY", "0x4AAAAAAEJ2yW0QjDiK6Rmj");
const episodeFastShell = env("EPISODE_FAST_SHELL_ENABLED", "false");

const define = {
  "process.env.NODE_ENV": JSON.stringify("production"),
  "process.env.PUBLIC_SITE_URL": JSON.stringify(siteUrl),
  "process.env.PUBLIC_API_URL": JSON.stringify(apiUrl),
  "process.env.PUBLIC_ASSET_URL": JSON.stringify(assetUrl),
  "process.env.PUBLIC_ADSENSE_CLIENT": JSON.stringify(adsenseClient),
  "process.env.PUBLIC_ADSENSE_SLOT": JSON.stringify(adsenseSlot),
  "process.env.PUBLIC_MONETAG_ZONE": JSON.stringify(monetagZone),
  "process.env.PUBLIC_TURNSTILE_SITEKEY": JSON.stringify(turnstileKey),
  "process.env.EPISODE_FAST_SHELL_ENABLED": JSON.stringify(episodeFastShell),
};

const absoluteAssets = {
  name: "absolute-assets",
  setup(build) {
    build.onResolve({ filter: /^\/(images|icons|portal|aeliana|gacha|fonts|assets)\// }, args => ({
      path: args.path,
      external: true,
    }));
  },
};

// No SSR (V8 puro), bibliotecas pesadas exclusivas do navegador só existem em
// hooks de efeito / dynamic(..., { ssr: false }). Stubá-las reduz o bundle SSR.
const serverBrowserStubs = {
  name: "server-browser-stubs",
  setup(build) {
    const pkgFilter = /^(three(\/.*)?|pixi\.js|hls\.js|ogl|lenis|gsap(\/.*)?|@gsap\/react|sucrase|socket\.io-client)$/;
    build.onResolve({ filter: pkgFilter }, args => ({
      path: args.path,
      namespace: "ssr-stub",
    }));
    const localFilter = /(^|\/)(lib\/gsap(\.ts)?|components\/animesice\/intro(\.js)?|roll-stage-engine(\.js)?|common-box-engine(\.ts)?|tier-box-engine(\.ts)?|trade-up-animation(\.ts)?|forja\/(forja|gem-forge)(\.js)?)$/;
    build.onResolve({ filter: localFilter }, args => ({
      path: args.path,
      namespace: "ssr-stub",
    }));
    build.onLoad({ filter: /.*/, namespace: "ssr-stub" }, () => ({
      contents: `
        const noop = function() {};
        const chain = new Proxy(noop, {
          get(_t, prop) {
            if (prop === Symbol.toPrimitive) return () => "";
            return chain;
          },
          apply() { return chain; },
          construct() { return chain; },
        });
        export default chain;
        export const gsap = chain;
        export const ScrollTrigger = chain;
        export const useGSAP = noop;
        export const io = () => ({ on: noop, off: noop, emit: noop, disconnect: noop, close: noop, connected: false });
        export const transform = () => ({ code: "" });
        export const tocarIntro = async () => {};
        export const Renderer = chain;
        export const Program = chain;
        export const Mesh = chain;
        export const Color = chain;
        export const Triangle = chain;
        export class RollStageEngine {}
        export class CommonBoxEngine {}
        export class TierBoxEngine {}
        export const runTradeUpAnimation = async () => {};
        export const RoomEnvironment = chain;
        export const EffectComposer = chain;
        export const OutputPass = chain;
        export const RenderPass = chain;
        export const ShaderPass = chain;
        export const UnrealBloomPass = chain;
        export const LineMaterial = chain;
        export const LineSegments2 = chain;
        export const LineSegmentsGeometry = chain;
      `,
      loader: "js",
    }));
  },
};

const alias = {
  "@": resolve(root, "src"),
  react: reactDir,
  "react-dom/server": join(reactDom, "cjs/react-dom-server-legacy.browser.production.js"),
};

// ---- routes & views -------------------------------------------------------

function walk(dir, out = []) {
  for (const entry of readdirSync(join(root, "app", dir), { withFileTypes: true })) {
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

function routeFromDir(dir) {
  if (dir === "." || dir === "") return "/";
  const segments = dir.split("/").filter(segment => !/^\(.+\)$/.test(segment));
  if (segments.length === 0) return "/";
  return "/" + segments.map(segment => {
    if (segment.startsWith("[") && segment.endsWith("]")) {
      const name = segment.slice(1, -1);
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`Invalid route parameter: ${segment}`);
      return `{${name}}`;
    }
    return encodeURIComponent(segment);
  }).join("/");
}

const allAppFiles = walk("");
const allAppSet = new Set(allAppFiles);
const files = allAppFiles
  .filter(file => file === "page.tsx" || file.endsWith("/page.tsx") || file === "not-found.tsx")
  .sort();

const layoutsMap = new Map();
function layoutIdent(file) {
  if (!layoutsMap.has(file)) layoutsMap.set(file, `Layout${layoutsMap.size}`);
  return layoutsMap.get(file);
}

const routeMeta = [];
const shapes = new Map();
const pages = [];
for (const file of files) {
  const route = file === "not-found.tsx" ? "#not-found" : routeFromDir(posix.dirname(file));
  const shape = route.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, "{}");
  if (shapes.has(shape)) throw new Error(`Conflicting route ${route}: app/${shapes.get(shape)} and app/${file}`);
  shapes.set(shape, file);
  if (route !== "#not-found") pages.push(route);
  const layouts = [];
  let dir = posix.dirname(file);
  while (true) {
    const layout = posix.join(dir, "layout.tsx");
    if (allAppSet.has(layout)) {
      layoutIdent(layout);
      layouts.push(layout);
    }
    if (dir === "." || dir === "") break;
    dir = posix.dirname(dir);
  }
  routeMeta.push({ route, file, layouts, pageIdent: `Page${routeMeta.length}` });
}

const layoutImports = [...layoutsMap]
  .map(([file, ident]) => `import ${ident} from ${JSON.stringify("./app/" + file)};`)
  .join("\n");

function pageTree(component, layouts) {
  let tree = `createElement(ErrorBoundary, { resetKey: pageKey, Fallback: ErrorPage },
    safeProps.loadError
      ? createElement(ErrorPage, { error: new Error(safeProps.loadError), reset: () => location.reload() })
      : createElement(${component}, { ...safeProps, key: pageKey }))`;
  for (const layout of layouts) {
    tree = `createElement(${layoutIdent(layout)}, null, ${tree})`;
  }
  return tree;
}

// ---- server bundle (síncrono no V8) ---------------------------------------

const serverPageImports = routeMeta
  .map(({ file, pageIdent }) => `import ${pageIdent} from ${JSON.stringify("./app/" + file)};`)
  .join("\n");

const serverCases = routeMeta
  .map(({ route, layouts, pageIdent }) => {
    const tree = pageTree(pageIdent, layouts);
    return `case ${JSON.stringify(route)}: return createElement(NavigationProvider, { path: pagePath }, ${tree});`;
  })
  .join("\n    ");

const serverSource = `import "./src/runtime/ssr-polyfills.ts";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { NavigationProvider } from ${JSON.stringify("./src/runtime/navigation.tsx")};
import { ErrorBoundary } from ${JSON.stringify("./src/runtime/error-boundary.tsx")};
import ErrorPage from ${JSON.stringify("./app/error.tsx")};
${layoutImports}
${serverPageImports}
function renderTree({ view, props }, pageKey) {
  const safeProps = props && typeof props === "object" ? props : {};
  const pagePath = typeof safeProps.path === "string" ? safeProps.path : "/";
  switch (view) {
    ${serverCases}
    default: return createElement(NavigationProvider, { path: "/" }, createElement("h1", null, "404"));
  }
}
globalThis.rustjxRender = input => renderToString(renderTree(input, input?.props?.path ?? "/"));`;

// ---- client bundle (ESM com code splitting por rota) ----------------------

const clientLoaders = routeMeta
  .map(({ route, file }) => `${JSON.stringify(route)}: () => import(${JSON.stringify("./app/" + file)})`)
  .join(",\n  ");

const clientLayoutCases = routeMeta
  .map(({ route, layouts }) => {
    const tree = pageTree("PageComp", layouts);
    return `case ${JSON.stringify(route)}: return createElement(NavigationProvider, { path: pagePath }, ${tree});`;
  })
  .join("\n    ");

const clientSource = `import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NavigationProvider, startNavigation } from ${JSON.stringify("./src/runtime/navigation.tsx")};
import { ErrorBoundary } from ${JSON.stringify("./src/runtime/error-boundary.tsx")};
import ErrorPage from ${JSON.stringify("./app/error.tsx")};
${layoutImports}

const routeLoaders = {
  ${clientLoaders}
};

async function loadPage(view) {
  const loader = routeLoaders[view] ?? routeLoaders["#not-found"];
  if (!loader) return () => createElement("h1", null, "404");
  const mod = await loader();
  return mod.default;
}

function renderTree(page, path, PageComp) {
  const safeProps = page && typeof page.props === "object" && page.props ? page.props : {};
  const pagePath = typeof safeProps.path === "string" ? safeProps.path : path;
  const pageKey = path || pagePath;
  switch (page.view) {
    ${clientLayoutCases}
    default: return createElement(NavigationProvider, { path: "/" }, createElement("h1", null, "404"));
  }
}

async function boot() {
  const propsEl = document.getElementById("props");
  if (!propsEl?.textContent) return;
  const input = JSON.parse(propsEl.textContent);
  const initialPath = typeof input?.props?.path === "string"
    ? input.props.path
    : (window.location.pathname + window.location.search);
  const InitialPage = await loadPage(input.view);
  let rendering = false;
  let failed = false;
  let navigated = false;
  const root = hydrateRoot(
    document.getElementById("root"),
    renderTree(input, initialPath, InitialPage),
    {
      onUncaughtError(error) {
        if (rendering) failed = true;
        else if (navigated) window.location.reload();
        else if (typeof window.reportError === "function") window.reportError(error);
        else console.error(error);
      },
    },
  );
  startNavigation(input, async (page, path, signal) => {
    const NextPage = await loadPage(page.view);
    if (signal.aborted) return;
    rendering = true;
    failed = false;
    try {
      flushSync(() => root.render(renderTree(page, path, NextPage)));
      if (failed) throw new Error("React could not render the destination");
      navigated = true;
    } finally {
      rendering = false;
    }
  });
}

try {
  await boot();
} catch (error) {
  console.error(error);
  window.dispatchEvent(new Event("animesice:chunk-error"));
}`;

rmSync(chunksDir, { recursive: true, force: true });
mkdirSync(chunksDir, { recursive: true });

const [serverBuild, clientBuild] = await Promise.all([
  esbuild.build({
    stdin: { contents: serverSource, resolveDir: root, sourcefile: "server.js" },
    write: false,
    outdir: dist,
    bundle: true,
    minify: true,
    format: "iife",
    platform: "browser",
    target: "es2020",
    jsx: "automatic",
    define,
    alias,
    loader: { ".module.css": "local-css", ".css": "css" },
    plugins: [absoluteAssets, serverBrowserStubs],
    logLevel: "silent",
  }),
  esbuild.build({
    stdin: { contents: clientSource, resolveDir: root, sourcefile: "client-entry.js" },
    write: false,
    outdir: chunksDir,
    publicPath: "/chunks/",
    entryNames: "entry-[hash]",
    chunkNames: "chunk-[hash]",
    bundle: true,
    splitting: true,
    treeShaking: true,
    minify: true,
    metafile: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    define,
    alias: { "@": resolve(root, "src"), react: reactDir },
    loader: { ".module.css": "local-css", ".css": "css" },
    plugins: [absoluteAssets],
    logLevel: "silent",
  }),
]);

const serverJs = serverBuild.outputFiles.find(f => f.path.endsWith(".js"))?.text;
if (!serverJs) throw new Error("Bundle server não produziu JavaScript");

let entryRel = "";
let clientCss = "";
const seenCss = new Set();
let chunkCount = 0;
let totalClientJsBytes = 0;
for (const file of clientBuild.outputFiles) {
  if (file.path.endsWith(".js")) {
    writeFileSync(file.path, file.contents);
    chunkCount++;
    totalClientJsBytes += file.contents.length;
    const rel = relative(chunksDir, file.path);
    if (rel.startsWith("entry-") && !rel.includes("/")) {
      entryRel = rel;
    }
  } else if (file.path.endsWith(".css")) {
    if (!seenCss.has(file.text)) {
      seenCss.add(file.text);
      clientCss += file.text + "\n";
    }
  }
}
if (!entryRel) throw new Error("Build ESM do cliente não produziu entrypoint");

// Bootstrap clássico servido por /assets/rustjx-v1-*.js que inicia o grafo ESM.
const clientBootstrap = `import(${JSON.stringify("/chunks/" + entryRel)}).catch(function(e){window.dispatchEvent(new Event("animesice:chunk-error"));throw e;});`;

// Mapa de modulepreload por rota extraído do metafile para evitar waterfall de chunks.
const chunksByEntry = new Map();
const normalizedOutputs = new Map();
for (const [rawOut, meta] of Object.entries(clientBuild.metafile.outputs)) {
  if (!rawOut.endsWith(".js")) continue;
  const rel = relative(chunksDir, resolve(root, rawOut)).replaceAll("\\", "/");
  if (!rel || rel.startsWith("..") || rel.includes("/")) continue;
  const publicPath = "/chunks/" + rel;
  normalizedOutputs.set(resolve(root, rawOut), { publicPath, meta });
  if (meta.entryPoint) {
    chunksByEntry.set(meta.entryPoint.replaceAll("\\", "/"), resolve(root, rawOut));
  }
}

const clientEntryOut = chunksByEntry.get("client-entry.js");
const entryDeps = (clientEntryOut ? normalizedOutputs.get(clientEntryOut)?.meta.imports ?? [] : [])
  .filter(imp => imp.kind === "import-statement")
  .map(imp => normalizedOutputs.get(resolve(root, imp.path))?.publicPath)
  .filter(Boolean);

const routeManifestViews = {};
for (const { route, file } of routeMeta) {
  const entryKey = `app/${file}`.replaceAll("\\", "/");
  const absOut = chunksByEntry.get(entryKey);
  if (!absOut) {
    throw new Error(`Chunk do metafile não encontrado para ${route} (${entryKey})`);
  }
  const entryOutput = normalizedOutputs.get(absOut);
  const preloads = new Set([entryOutput.publicPath, ...entryDeps]);
  for (const imp of entryOutput.meta.imports ?? []) {
    if (imp.kind !== "import-statement") continue;
    const dep = normalizedOutputs.get(resolve(root, imp.path));
    if (dep) preloads.add(dep.publicPath);
  }
  routeManifestViews[route] = [...preloads];
}
writeFileSync(
  join(dist, "chunks-manifest.json"),
  JSON.stringify({ entry: `/chunks/${entryRel}`, views: routeManifestViews }),
);

// ---- styles ---------------------------------------------------------------

const globalsPath = join(root, "app/globals.css");
const globalCss = readFileSync(globalsPath, "utf8");
const processed = await postcss([tailwind({ base: root })]).process(globalCss, { from: globalsPath });
const minifiedCss = await esbuild.transform(`${processed.css}\n${clientCss}`, {
  loader: "css",
  minify: true,
  target: "chrome120",
});
const style = minifiedCss.code;
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, "style.css"), style);

// ---- legacy blog fallback & head ------------------------------------------

async function evaluate(contents, resolveDir, platform = "node", extraDefine = define) {
  const result = await esbuild.build({
    stdin: { contents, resolveDir, sourcefile: "eval.js" },
    write: false,
    bundle: true,
    format: "cjs",
    platform,
    target: "node20",
    jsx: "automatic",
    define: extraDefine,
    alias,
    loader: { ".module.css": "local-css", ".css": "css" },
    plugins: [absoluteAssets],
    logLevel: "silent",
  });
  const code = result.outputFiles[0].text;
  const module = { exports: {} };
  new Function("module", "exports", "require", code)(module, module.exports, requireApp);
  return module.exports;
}

const blog = await evaluate('export { legacyBlogPosts } from "./src/features/blog/utils.ts";', root);
writeFileSync(join(dist, "legacy-blog.json"), JSON.stringify(blog.legacyBlogPosts));

const headModule = await evaluate(
  `import { createElement } from "react";
   import { renderToStaticMarkup } from "react-dom/server";
   import Head from "./src/runtime/head.tsx";
   export default () => renderToStaticMarkup(createElement(Head));`,
  root,
);
const headHtml = `${headModule.default()}<link rel="modulepreload" href="/chunks/${entryRel}">`;
if (!headHtml.includes("ANIMESICE_CHUNK_RECOVERY_EXHAUSTED")) {
  throw new Error("head.html não contém o script de recuperação de chunks");
}
writeFileSync(join(dist, "head.html"), headHtml);
const bootScripts = [...headHtml.matchAll(/<script id="(intro-bootstrap|chunk-recovery)">([\s\S]*?)<\/script>/g)];
if (bootScripts.length !== 2 || bootScripts[0][1] === bootScripts[1][1]) {
  throw new Error("Scripts de inicialização ausentes ou duplicados");
}
const hashes = bootScripts.map(([, , code]) =>
  `'sha256-${createHash("sha256").update(code.replace(/\r\n?/g, "\n")).digest("base64")}'`,
);
writeFileSync(join(dist, "csp-hashes.txt"), hashes.join(" "));

// ---- runtime files --------------------------------------------------------

writeFileSync(join(dist, "server.js"), serverJs);
writeFileSync(join(dist, "client.js"), clientBootstrap);
writeFileSync(
  join(dist, "public.json"),
  JSON.stringify({
    PUBLIC_API_URL: apiUrl,
    PUBLIC_SITE_URL: siteUrl,
    PUBLIC_ASSET_URL: assetUrl,
    INCLUDE_LOCAL_API: process.env.INCLUDE_LOCAL_API || "0",
    MOCK_BACKEND_PORT: process.env.MOCK_BACKEND_PORT || "3001",
    EPISODE_FAST_SHELL_ENABLED: episodeFastShell,
  }),
);

function rustString(text) {
  return '"' + text.replace(/["\\\r\n\0]/g, c => {
    if (c === "\r") return "\\r";
    if (c === "\n") return "\\n";
    if (c === "\0") return "\\0";
    return "\\" + c;
  }) + '"';
}
writeFileSync(join(dist, "routes.rs"), `&[${pages.sort().map(rustString).join(",")}]`);

console.log(
  `RustJX bundle: ${pages.length} rotas, ${chunkCount} chunks ESM (${Math.round(totalClientJsBytes / 1024)} KiB total), server ${Math.round(serverJs.length / 1024)} KiB, estilo ${Math.round(style.length / 1024)} KiB`,
);
