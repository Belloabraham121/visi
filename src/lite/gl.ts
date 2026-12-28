// Shared offscreen WebGL renderer for incantly-mascot/lite.
import { FRAGMENT_LITE, VERTEX_LITE } from "./shader.ts";

export type LiteProgram = {
  set: (name: string, x: number, y?: number, z?: number, w?: number) => void;
  setList: (name: string, size: 2 | 3 | 4, values: number[]) => void;
};

export type LiteRenderer = {
  readonly canvas: HTMLCanvasElement;
  begin: (width: number, height: number) => LiteProgram;
  syncOutline: (owner: object, version: number, width: number, height: number, bytes: Uint8Array) => void;
  draw: () => void;
};

let shared: LiteRenderer | null = null;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "Shader compile failed");
  return s;
}

export function getLiteRenderer(): LiteRenderer {
  if (shared && !shared.canvas.getContext("webgl")?.isContextLost()) return shared;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true });
  if (!gl) throw new Error("incantly: WebGL is not available");
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    if (shared?.canvas === canvas) shared = null;
  });

  const prog = gl.createProgram()!;
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_LITE);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_LITE);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "Program link failed");
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(prog, "uOutline"), 0);

  const cache = new Map<string, WebGLUniformLocation | null>();
  const loc = (n: string) => {
    let u = cache.get(n);
    if (u === undefined) {
      u = gl.getUniformLocation(prog, n);
      cache.set(n, u);
    }
    return u;
  };
  const program: LiteProgram = {
    set(n, x, y, z, w) {
      const u = loc(n);
      if (!u) return;
      if (y === undefined) gl.uniform1f(u, x);
      else if (z === undefined) gl.uniform2f(u, x, y);
      else if (w === undefined) gl.uniform3f(u, x, y, z);
      else gl.uniform4f(u, x, y, z, w);
    },
    setList(n, size, v) {
      const u = loc(n);
      if (!u) return;
      if (size === 2) gl.uniform2fv(u, v);
      else if (size === 3) gl.uniform3fv(u, v);
      else gl.uniform4fv(u, v);
    },
  };

  let lastOwner: object | null = null;
  let lastVersion = -1;
  shared = {
    canvas,
    begin(w, h) {
      if (canvas.width < w) canvas.width = w;
      if (canvas.height < h) canvas.height = h;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, w, h);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return program;
    },
    syncOutline(owner, version, w, h, bytes) {
      if (lastOwner === owner && lastVersion === version) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      lastOwner = owner;
      lastVersion = version;
    },
    draw() {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return shared;
}
