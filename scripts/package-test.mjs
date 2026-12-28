// Loads the built package by its own name, as an installing app does, and renders the component on a server.
// Checks the entry point, the files the package ships and that a server render needs no window.
// Usage: npm run build && node scripts/package-test.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToString } from "react-dom/server";

let failed = 0;
const check = (what, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail === "" ? "" : `: ${detail}`}`);
};

// Node resolves the package's own name through `exports` in package.json.
const incantly = await import("incantly-mascot");
const wanted = ["Incantly", "useIncantly", "createIncantly", "expressTool", "FEELING_NAMES", "ACTIVITY_NAMES", "ACCENT_NAMES", "FIGURE_NAMES", "HEAD_NAMES", "BODY_NAMES"];
const missing = wanted.filter((name) => !(name in incantly));
const extra = Object.keys(incantly).filter((name) => !wanted.includes(name));
check("the package loads by name and exports these names", missing.length === 0, missing.length || extra.length ? `missing ${missing.join(", ") || "none"}, extra ${extra.join(", ") || "none"}` : wanted.join(", "));

const first = readFileSync(new URL("../dist/react/incantly.js", import.meta.url), "utf8").split("\n")[0];
check("the component's file starts with the client directive", first === '"use client";', first);

// A server has no window and no canvas. The render gives the empty canvas and the browser draws on it.
const store = incantly.createIncantly({ figure: "visitor" });
store.feel("curious");
store.think();
check("the calls work with no window", store.state.activity === "thinking" && store.state.feeling !== null, store.state.activity);
const html = renderToString(createElement(incantly.Incantly, { incantly: store, framing: "face", target: { current: null } }));
check("the component renders on a server", html.startsWith("<canvas") && html.includes('role="img"'), html.slice(0, 60));
check("view settings stay off the canvas attributes", !html.includes("framing=") && !html.includes("target="));

// What `npm pack` would put in the tarball.
const [pack] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: new URL("..", import.meta.url), encoding: "utf8" }));
const paths = pack.files.map((file) => file.path);
const stray = paths.filter((path) => !/^dist\/(core|react|lite|micro)\/.+\.(js|d\.ts)$/.test(path) && !["package.json", "LICENSE", "README.md"].includes(path));
check("the package holds the build, the readme and the package file", stray.length === 0, stray.length ? `also ${stray.join(", ")}` : `${paths.length} files, ${Math.round(pack.unpackedSize / 1024)} kB unpacked`);
check("the package holds the entry point and its types", paths.includes("dist/react/index.js") && paths.includes("dist/react/index.d.ts"));
check("the package includes the licence and README", paths.includes("LICENSE") && paths.includes("README.md"));

// Images need to resolve when the README is viewed outside the repository.
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const images = [...readme.matchAll(/<img src="([^"]+)"/g)].map(match => match[1]);
const prefix = "https://raw.githubusercontent.com/joshkim456/visi/main/";
check("every README image has a public URL and a corresponding file", images.length > 0 && images.every(src =>
  src.startsWith(prefix) && readFileSync(new URL("../" + src.slice(prefix.length), import.meta.url)).length > 0), images.length);

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
