// Strips GLSL comments and redundant whitespace from compiled shader JS files in dist/core/shader/ and dist/lite/.
// For dist/lite/shader.js, also collapses newlines, shortens float literals, merges consecutive uniform declarations,
// and renames internal GLSL identifiers + uniforms in lockstep across dist/lite/{shader,render,gl}.js and dist/micro/index.js.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function walk(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith(".js")) out.push(full);
  }
  return out;
}

const GLSL_KEEP = new Set([
  "attribute", "const", "uniform", "varying", "break", "continue", "do", "for", "while",
  "if", "else", "in", "out", "inout", "float", "int", "void", "bool", "true", "false",
  "lowp", "mediump", "highp", "precision", "invariant", "discard", "return", "struct",
  "mat2", "mat3", "mat4", "vec2", "vec3", "vec4", "ivec2", "ivec3", "ivec4", "bvec2", "bvec3", "bvec4",
  "sampler2D", "samplerCube", "main",
  "radians", "degrees", "sin", "cos", "tan", "asin", "acos", "atan", "pow", "exp", "log",
  "exp2", "log2", "sqrt", "inversesqrt", "abs", "sign", "floor", "ceil", "fract", "mod",
  "min", "max", "clamp", "mix", "step", "smoothstep", "length", "distance", "dot", "cross",
  "normalize", "faceforward", "reflect", "refract", "matrixCompMult", "lessThan",
  "lessThanEqual", "greaterThan", "greaterThanEqual", "equal", "notEqual", "any", "all",
  "not", "texture2D", "texture2DProj", "textureCube", "dFdx", "dFdy", "fwidth",
  "gl_Position", "gl_PointSize", "gl_FragCoord", "gl_FrontFacing", "gl_FragColor", "gl_FragData", "gl_PointCoord",
  "aPos",
]);

function shortId(n, prefix = "") {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (n < 52) return prefix + chars[n];
  return prefix + chars[Math.floor((n - 52) / 52)] + chars[(n - 52) % 52];
}

function shortenFloats(glsl) {
  return glsl
    .replace(/\b0\.(\d+)\b/g, (_, d) => (d === "0" ? "0." : `.${d}`))
    .replace(/\b([1-9]\d*)\.0\b/g, "$1.");
}

function mergeUniforms(glsl) {
  // Group consecutive `uniform <type> <decl>;` statements into `uniform <type> <d1>,<d2>,...;`
  const groups = new Map();
  const rest = glsl.replace(/uniform\s+(\w+)\s+([^;]+);/g, (_, type, decl) => {
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(decl.trim());
    return "";
  });
  let header = "";
  for (const [type, decls] of groups.entries()) {
    header += `uniform ${type} ${decls.join(",")};`;
  }
  return rest.replace("precision highp float;", "precision highp float;" + header);
}

function minifyLiteGlsl(glsl) {
  const uniformMap = new Map();
  let uIdx = 0;
  for (const m of glsl.matchAll(/\buniform\s+\w+\s+(u\w+)/g)) {
    const name = m[1];
    if (!uniformMap.has(name)) {
      uniformMap.set(name, "u" + shortId(uIdx++));
    }
  }

  const keep = new Set(GLSL_KEEP);
  for (const shortU of uniformMap.values()) keep.add(shortU);
  // Reserve all existing 1-2 char identifiers so generated names never collide
  for (const m of glsl.matchAll(/(^|[^.\w])([A-Za-z_]\w?)\b/g)) keep.add(m[2]);

  let out = glsl.replace(/(^|[^.\w])(u\w+)\b/g, (full, pre, id) => {
    const rep = uniformMap.get(id);
    return rep ? pre + rep : full;
  });

  const freq = new Map();
  const tokenRe = /(^|[^.\w])([A-Za-z_]\w{2,})\b/g;
  for (const m of out.matchAll(tokenRe)) {
    const id = m[2];
    if (!keep.has(id) && !uniformMap.has(id)) {
      freq.set(id, (freq.get(id) ?? 0) + 1);
    }
  }
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const idMap = new Map();
  let idx = 0;
  for (const [id] of sorted) {
    let s = shortId(idx++);
    while (keep.has(s) || freq.has(s) || s.startsWith("u")) s = shortId(idx++);
    keep.add(s);
    idMap.set(id, s);
  }
  out = out.replace(tokenRe, (full, pre, id) => {
    const rep = idMap.get(id);
    return rep ? pre + rep : full;
  });

  out = mergeUniforms(out);
  out = shortenFloats(out);
  return { out, uniformMap };
}

function compactGlslBody(glsl, singleLine) {
  const leadNl = glsl.startsWith("\n") ? "\n" : "";
  const trailNl = glsl.endsWith("\n") ? "\n" : "";
  const lines = glsl
    .split("\n")
    .map((line) => {
      const cut = line.indexOf("//");
      const clean = (cut >= 0 ? line.slice(0, cut) : line).trim();
      if (!clean) return "";
      if (clean.startsWith("#")) return clean;
      return clean
        .replace(/[ \t]+/g, " ")
        .replace(/ *([+\-*/=,;(){}<>?:!&|]) */g, "$1");
    })
    .filter(Boolean);
  if (lines.length === 0) return singleLine ? "" : (leadNl || trailNl ? "\n" : "");
  if (singleLine && !lines.some((l) => l.startsWith("#"))) {
    return lines.join(" ").replace(/([;{}]) /g, "$1");
  }
  return leadNl + lines.join("\n") + trailNl;
}

let liteUniformMap = null;

function compactFile(filePath) {
  const isLiteShader = filePath.endsWith("/lite/shader.js") || filePath.endsWith("\\lite\\shader.js");
  const src = readFileSync(filePath, "utf8");
  let out = "";
  let i = 0;
  const marker = "/* glsl */ `";
  while (i < src.length) {
    const idx = src.indexOf(marker, i);
    if (idx === -1) {
      out += src.slice(i);
      break;
    }
    out += src.slice(i, idx) + "`";
    let j = idx + marker.length;
    let body = "";
    const parts = [];
    while (j < src.length) {
      if (src[j] === "\\" && j + 1 < src.length) {
        body += src[j] + src[j + 1];
        j += 2;
        continue;
      }
      if (src[j] === "$" && src[j + 1] === "{") {
        parts.push({ type: "glsl", text: body });
        body = "";
        let expr = "${";
        j += 2;
        let depth = 1;
        while (j < src.length && depth > 0) {
          if (src[j] === "{") depth++;
          else if (src[j] === "}") depth--;
          expr += src[j];
          j++;
        }
        parts.push({ type: "expr", text: expr });
        continue;
      }
      if (src[j] === "`") {
        parts.push({ type: "glsl", text: body });
        j++;
        break;
      }
      body += src[j];
      j++;
    }
    if (isLiteShader) {
      const joined = parts.map((p, k) => (p.type === "glsl" ? compactGlslBody(p.text, true) : `__PH_${k}__`)).join("");
      const { out: minified, uniformMap } = minifyLiteGlsl(joined);
      if (uniformMap.size > 0) liteUniformMap = uniformMap;
      let finalStr = minified;
      for (let k = 0; k < parts.length; k++) {
        if (parts[k].type === "expr") finalStr = finalStr.replace(`__PH_${k}__`, parts[k].text);
      }
      out += finalStr + "`";
    } else {
      for (const p of parts) {
        out += p.type === "glsl" ? compactGlslBody(p.text, false) : p.text;
      }
      out += "`";
    }
    i = j;
  }
  if (out !== src) writeFileSync(filePath, out, "utf8");
}

for (const dir of ["../dist/core/shader", "../dist/lite"]) {
  for (const file of walk(new URL(dir, import.meta.url).pathname)) {
    compactFile(file);
  }
}

if (liteUniformMap) {
  for (const rel of ["../dist/lite/render.js", "../dist/lite/gl.js", "../dist/micro/index.js"]) {
    const p = new URL(rel, import.meta.url).pathname;
    if (!existsSync(p)) continue;
    let code = readFileSync(p, "utf8");
    for (const [orig, short] of liteUniformMap.entries()) {
      code = code.replaceAll(`"${orig}"`, `"${short}"`);
    }
    writeFileSync(p, code, "utf8");
  }
}
