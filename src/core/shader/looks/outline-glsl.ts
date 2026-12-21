// The outline looks. Each has a number (see outline.ts) and is drawn by lookOutlined below.
// coordOutline may move a pixel to a coarser grid before the figure is drawn (pixel art does).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const OUTLINE_GLSL = /* glsl */ `
vec2 coordOutline(float id, vec2 frag) {
  return frag;
}

// How lit the pixel is, 0 dark to 1 bright: the light on the surface blended with the figure's own brightness.
float lookOutlineTone(Look L) {
  float t = mix(lookLight(L.normal), lookLuma(L.colour), 0.5);
  return clamp(t, 0.0, 1.0);
}

// Paper and ink over a transparent page: ink 'k' over paper where the figure is, the line alone round it.
vec4 lookOutlineCompose(Look L, vec3 paper, vec3 ink, float k, float line) {
  vec3 c = mix(paper, ink, clamp(max(k, line), 0.0, 1.0));
  return vec4(c, max(L.alpha, line));
}

// 1 on an eye, so the eye stays paper white.
float lookOutlineEye(Look L) { return smoothstep(0.35, 0.9, L.eye); }
// A thin ring where an eye begins.
float lookOutlineEyeRing(Look L) { return (1.0 - smoothstep(0.05, 0.2, abs(L.eye - 0.4))) * L.alpha; }

vec4 lookOutlineManga(Look L) {
  vec3 ink = lookInk(vec3(0.04, 0.03, 0.05));
  vec3 paper = lookPaper(vec3(0.98, 0.97, 0.94));
  float t = lookOutlineTone(L);
  float s = uLookSize;
  float line = lookOutline(L, 3.0 * s);
  // Screentone: dots grow as the light falls.
  float dots = lookDots(L.frag, 6.0 * s, 0.7854, smoothstep(0.75, 0.15, t)) * smoothstep(0.85, 0.7, t);
  // Hatching in the deepest shadow.
  float hatch = lookHatch(L.frag, 5.0 * s, -0.6, 0.5) * smoothstep(0.28, 0.1, t);
  float k = max(dots, hatch) * (1.0 - lookOutlineEye(L));
  // An ink ring round each eye, so a white eye still reads on white paper.
  line = max(line, lookOutlineEyeRing(L));
  return lookOutlineCompose(L, paper, ink, k, line);
}

vec4 lookOutlineInkLine(Look L) {
  vec3 ink = lookInk(vec3(0.02, 0.02, 0.03));
  vec3 paper = lookPaper(vec3(1.0));
  float line = lookOutline(L, 2.5 * uLookSize);
  float inner = 0.0;
#ifdef GL_OES_standard_derivatives
  // A fine line where the light changes fast: brow, jaw, eye socket.
  inner = L.alpha * smoothstep(0.10, 0.22, fwidth(lookOutlineTone(L))) * 0.9;
#endif
  return lookOutlineCompose(L, paper, ink, lookOutlineEye(L) * L.alpha, max(line, inner));
}

vec4 lookOutlineWoodcut(Look L) {
  vec3 ink = lookInk(vec3(0.05, 0.035, 0.03));
  vec3 paper = lookPaper(vec3(0.96, 0.92, 0.82));
  float t = lookOutlineTone(L);
  float s = uLookSize;
  // Wobbled parallel cuts that bend with the form, thicker in shadow.
  float wob = (lookFbm(L.frag * 0.02) - 0.5) * 14.0 + L.normal.x * 10.0;
  float d = abs(fract((L.frag.y + wob + L.normal.y * 8.0) / (7.0 * s)) - 0.5) * 2.0;
  float cut = 1.0 - d;
  float need = smoothstep(0.85, 0.1, t);
  float k = smoothstep(1.0 - need * 1.05, 1.0 - need * 1.05 + 0.12, cut);
  k *= step(0.18, lookNoise(L.frag * 0.35)) * L.alpha;
  float line = lookOutline(L, 5.0 * s) * step(0.25, lookNoise(L.frag * 0.3 + 3.0));
  k *= 1.0 - lookOutlineEye(L);
  float ink2 = step(0.5, max(k, line));
  return vec4(mix(paper, ink, ink2), max(L.alpha, ink2));
}

vec4 lookOutlineCharcoal(Look L) {
  vec3 ink = lookInk(vec3(0.1, 0.1, 0.11));
  vec3 paper = lookPaper(vec3(0.93, 0.91, 0.87));
  float t = lookOutlineTone(L);
  float s = uLookSize;
  float grain = lookNoise(L.frag * 0.9 / s);
  float tooth = lookNoise(L.frag * 0.5 / s + 9.0);
  float stroke = lookNoise(vec2(dot(L.frag, vec2(0.8, -0.6)) * 0.06 / s, dot(L.frag, vec2(0.6, 0.8)) * 0.008 / s));
  float dark = pow(clamp(1.0 - t, 0.0, 1.0), 1.4) * 1.25;
  dark = clamp(dark + (stroke - 0.5) * 0.35, 0.0, 1.0);
  float k = dark * smoothstep(0.25, 0.75, grain * 0.5 + tooth * 0.5 + dark * 0.6);
  float line = lookOutline(L, 6.0 * s) * (0.55 + 0.45 * lookNoise(L.frag * 0.15 / s)) * step(0.2, grain + 0.1);
  float smudge = (1.0 - smoothstep(0.0, 14.0 * s, lookEdgePx(L))) * 0.5 * (1.0 - L.alpha) * grain;
  k *= 1.0 - lookOutlineEye(L);
  vec3 c = mix(paper, ink, clamp(max(k, line), 0.0, 1.0));
  return vec4(c, max(L.alpha, max(line, smudge)));
}

vec4 lookOutlineInkWash(Look L) {
  vec3 ink = lookInk(vec3(0.07, 0.07, 0.09));
  vec3 paper = lookPaper(vec3(0.96, 0.95, 0.92));
  float t = lookOutlineTone(L);
  float s = uLookSize;
  // Diluted wash in a few bleeding steps; most of the face stays paper.
  float bleed = lookFbm(L.frag * 0.012 / s);
  float w = smoothstep(0.55, 0.05, t + (bleed - 0.5) * 0.35);
  w = floor(w * 3.0 + 0.5) / 3.0 * 0.75 + w * 0.25;
  float wash = w * 0.62;
  // A few strong dry brush edges, mostly on the shadow side.
  float edge = lookOutline(L, 3.5 * s);
  float side = smoothstep(0.55, 0.15, lookLight(L.normal));
  float brush = edge * (0.35 + 0.65 * side) * smoothstep(0.25, 0.55, lookNoise(L.frag * 0.08 / s) + side * 0.4);
  // Mist below the figure.
  float low = smoothstep(0.1, -0.9, L.p.y / max(L.size, 1e-3));
  float mist = low * (1.0 - smoothstep(0.8, 2.2, abs(L.p.x) / max(L.size, 1e-3))) * (0.35 + 0.65 * lookFbm(L.frag * 0.008 / s + L.time * 0.02)) * 0.45;
  // The mist thins out before the canvas ends, so it has no hard bottom edge.
  mist *= smoothstep(0.0, 0.12 * L.res.y, L.screen.y);
  float k = clamp(max(max(wash, brush), lookOutlineEye(L) * L.alpha * 0.85), 0.0, 1.0);
  vec3 c = mix(paper, ink, k);
  c = mix(c, mix(paper, ink, 0.25), mist * (1.0 - L.alpha));
  return vec4(c, max(L.alpha, max(brush, mist)));
}

vec4 lookOutlined(float id, Look L) {
  if (id < 20.5) return lookOutlineManga(L);
  if (id < 21.5) return lookOutlineInkLine(L);
  if (id < 22.5) return lookOutlineWoodcut(L);
  if (id < 23.5) return lookOutlineCharcoal(L);
  return lookOutlineInkWash(L);
}
`;
