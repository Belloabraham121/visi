// Small WebGL helpers and a single shared offscreen renderer so any number of mascots
// share one WebGL context and compile each shader at most once per page. No React.
import { FRAGMENT, FRAGMENT_BASE, FRAGMENT_STYLED, VERTEX } from "./shader/shader.ts";

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Shader compile failed");
  }
  return shader;
}

export type Program = {
  /** Sets a float, vec2, vec3 or vec4 uniform by name. */
  set: (name: string, x: number, y?: number, z?: number, w?: number) => void;
  /** Sets an array of vec2, vec3 or vec4 uniforms from a flat list. */
  setList: (name: string, size: 2 | 3 | 4, values: number[]) => void;
  /** Uploads RGBA bytes as a smoothly read texture on `unit` and points a sampler at it. A later call writes over the same texture. */
  table: (name: string, unit: number, width: number, height: number, bytes: Uint8Array) => void;
};

type InternalProgram = Program & {
  raw: WebGLProgram;
  position: number;
  locate: (name: string) => WebGLUniformLocation | null;
};

function buildProgram(gl: WebGLRenderingContext, fragmentSource: string, sharedBuffer?: WebGLBuffer | null): InternalProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create program");
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? "Program link failed");
  }
  gl.useProgram(program);

  const buffer = sharedBuffer ?? gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  if (!sharedBuffer) {
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }
  const position = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const cache = new Map<string, WebGLUniformLocation | null>();
  const locate = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
    return cache.get(name) ?? null;
  };
  const textures = new Map<number, WebGLTexture | null>();
  return {
    raw: program,
    position,
    locate,
    set(name, x, y, z, w) {
      const at = locate(name);
      if (!at) return;
      if (y === undefined) gl.uniform1f(at, x);
      else if (z === undefined) gl.uniform2f(at, x, y);
      else if (w === undefined) gl.uniform3f(at, x, y, z);
      else gl.uniform4f(at, x, y, z, w);
    },
    table(name, unit, width, height, bytes) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      if (!textures.has(unit)) {
        textures.set(unit, gl.createTexture());
        gl.bindTexture(gl.TEXTURE_2D, textures.get(unit) ?? null);
        // WebGL 1 reads a texture whose sides are not powers of two only when it is clamped and has no mipmaps.
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.uniform1i(locate(name), unit);
      }
      gl.bindTexture(gl.TEXTURE_2D, textures.get(unit) ?? null);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    },
    setList(name, size, values) {
      const at = locate(name);
      if (!at) return;
      if (size === 2) gl.uniform2fv(at, values);
      else if (size === 3) gl.uniform3fv(at, values);
      else gl.uniform4fv(at, values);
    },
  };
}

/** Compiles the figure's shader and binds a full-screen triangle. */
export function createProgram(gl: WebGLRenderingContext, fragmentSource: string = FRAGMENT): Program {
  gl.getExtension("OES_standard_derivatives");
  return buildProgram(gl, fragmentSource);
}

export type SharedRenderer = {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGLRenderingContext;
  /** Prepares viewport, scissor, and active shader program (base vs styled) for a draw of (width, height). */
  begin: (width: number, height: number, styled: boolean) => Program;
  /** Uploads the outline lookup texture only when switching mascot instances or after a morph. */
  syncOutline: (owner: object, version: number, width: number, height: number, bytes: Uint8Array) => void;
  /** Draws the full-screen triangle into the active viewport. */
  draw: () => void;
};

let shared: SharedRenderer | null = null;

/**
 * Returns the page-wide shared offscreen WebGL renderer, creating it on first use.
 * Compiles `FRAGMENT_BASE` on first Classic draw and `FRAGMENT_STYLED` lazily only if a look is used.
 */
export function getSharedRenderer(): SharedRenderer {
  if (shared && !shared.gl.isContextLost()) return shared;

  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const gl = canvas.getContext("webgl", {
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error("incantly: WebGL is not available");

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    if (shared?.canvas === canvas) shared = null;
  });

  // One shared full-screen triangle VBO and one shared outline texture on unit 0.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const outlineTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, outlineTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  let baseProgram: InternalProgram | null = null;
  let styledProgram: InternalProgram | null = null;
  let activeProgram: InternalProgram | null = null;
  let lastOwner: object | null = null;
  let lastVersion = -1;

  const activate = (styled: boolean): InternalProgram => {
    let next: InternalProgram;
    if (styled) {
      if (!styledProgram) {
        gl.getExtension("OES_standard_derivatives");
        styledProgram = buildProgram(gl, FRAGMENT_STYLED, buffer);
        gl.uniform1i(styledProgram.locate("uOutline"), 0);
      }
      next = styledProgram;
    } else {
      if (!baseProgram) {
        baseProgram = buildProgram(gl, FRAGMENT_BASE, buffer);
        gl.uniform1i(baseProgram.locate("uOutline"), 0);
      }
      next = baseProgram;
    }
    if (activeProgram !== next) {
      gl.useProgram(next.raw);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(next.position);
      gl.vertexAttribPointer(next.position, 2, gl.FLOAT, false, 0, 0);
      activeProgram = next;
    }
    return next;
  };

  shared = {
    canvas,
    gl,
    begin(width, height, styled) {
      if (canvas.width < width) canvas.width = width;
      if (canvas.height < height) canvas.height = height;
      const program = activate(styled);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, width, height);
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return program;
    },
    syncOutline(owner, version, width, height, bytes) {
      if (lastOwner === owner && lastVersion === version) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, outlineTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      lastOwner = owner;
      lastVersion = version;
    },
    draw() {
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return shared;
}
