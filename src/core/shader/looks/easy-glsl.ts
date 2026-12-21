// The easy looks. Each has a number (see easy.ts) and is drawn by lookEasy below.
// coordEasy may move a pixel to a coarser grid before the figure is drawn (pixel art does).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const EASY_GLSL = /* glsl */ `
vec2 coordEasy(float id, vec2 frag) {
  if (abs(id - 3.0) < 0.5) {
    float n = max(2.0, floor(8.0 * uLookSize + 0.5));
    return floor(frag / n) * n + n * 0.5;
  }
  if (abs(id - 9.0) < 0.5) {
    // Slices of rows slide sideways now and then.
    float t = floor(uClock * 7.0);
    float row = floor(frag.y / 14.0);
    float h = lookHash(vec2(row, t));
    float on = step(0.86, lookHash(vec2(row * 1.7, t + 3.0)));
    float big = step(0.985, lookHash(vec2(floor(frag.y / 60.0), t + 9.0)));
    return vec2(frag.x + on * (h - 0.5) * 50.0 * uLookSize + big * 40.0, frag.y);
  }
  return frag;
}

// An eye stays bright and readable.
vec3 lookEasyEye(vec3 c, Look L, vec3 eyeCol) { return mix(c, eyeCol, L.eye); }

vec4 lookAnime(Look L) {
  vec3 h = lookHsv(L.colour);
  float l = lookLight(L.normal);
  vec3 base = lookRgb(h.x, clamp(h.y * 1.3 + 0.25, 0.0, 1.0), 1.0);
  float band = l < 0.4 ? 0.0 : (l < 0.72 ? 1.0 : 2.0);
  vec3 shade = base * vec3(0.5, 0.45, 0.75);
  vec3 c = band < 0.5 ? shade : (band < 1.5 ? base * 0.9 : mix(base, vec3(1.0), 0.28));
  c *= 0.55 + 0.6 * h.z;
  float spec = L.head * step(0.93, dot(normalize(L.normal), normalize(LOOK_LIGHT))) * (1.0 - L.eye);
  c = mix(c, vec3(1.0), spec);
  c = mix(c, vec3(0.06, 0.04, 0.12), lookOutline(L, 3.0));
  return vec4(lookEasyEye(c, L, vec3(1.0)), L.alpha);
}

vec4 lookFlatVector(Look L) {
  vec3 h = lookHsv(L.colour);
  float l = lookLight(L.normal) * 0.5 + h.z * 0.5;
  float t = lookBands(l, 4.0);
  vec3 c = lookRgb(h.x, clamp(h.y * 1.2 + 0.2, 0.0, 1.0), 0.45 + 0.55 * t);
  return vec4(lookEasyEye(c, L, vec3(1.0)), L.alpha);
}

vec4 lookPixel(Look L) {
  vec3 h = lookHsv(L.colour);
  vec3 c = lookPosterize(lookRgb(h.x, clamp(h.y * 1.5 + 0.2, 0.0, 1.0), 0.4 + 0.6 * lookBands(lookLight(L.normal), 3.0)), 4.0);
  float a = step(0.5, L.alpha);
  return vec4(lookEasyEye(c, L, vec3(1.0)), a);
}

vec4 lookPopArt(Look L) {
  vec3 h = lookHsv(L.colour);
  float l = lookLight(L.normal) * 0.6 + h.z * 0.4;
  vec3 fill = lookRgb(fract(h.x * 0.6 + 0.02), 1.0, 1.0);
  vec3 ink = vec3(0.04);
  float dots = lookDots(L.frag, 9.0 * uLookSize, 0.785, 1.0 - smoothstep(0.1, 0.8, l));
  vec3 c = mix(fill, ink, dots * 0.9);
  c = mix(c, ink, lookOutline(L, 4.5));
  return vec4(lookEasyEye(c, L, vec3(1.0, 1.0, 0.9)), L.alpha);
}

vec4 lookMinimal(Look L) {
  float l = lookLight(L.normal);
  vec3 a = lookInk(vec3(0.93, 0.35, 0.28));
  vec3 b = lookPaper(vec3(0.97, 0.9, 0.82));
  vec3 c = l > 0.5 ? b : a;
  return vec4(lookEasyEye(c, L, vec3(0.1, 0.1, 0.12)), L.alpha);
}

vec4 lookPointillism(Look L) {
  vec3 h = lookHsv(L.colour);
  vec3 c = lookPaper(vec3(0.98, 0.97, 0.93));
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float sz = (7.0 - 2.5 * fi) * uLookSize;
    float ang = 0.5 + fi * 0.9;
    mat2 r = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 q = r * L.frag / sz;
    vec2 cell = floor(q);
    vec2 f = fract(q) - 0.5;
    vec2 j = (lookHash2(cell + fi * 7.0) - 0.5) * 0.35;
    float hu = fract(h.x + (lookHash(cell + fi) - 0.5) * 0.3);
    vec3 dc = lookRgb(hu, clamp(h.y * 1.1 + 0.3, 0.0, 1.0), clamp(h.z * 1.05 + 0.1, 0.0, 1.0));
    float m = 1.0 - smoothstep(0.26, 0.4, length(f - j));
    c = mix(c, dc, m * (0.9 - 0.4 * fi + 0.4 * fi * h.z));
  }
  return vec4(lookEasyEye(c, L, vec3(0.05, 0.1, 0.35)), L.alpha);
}

vec4 lookLowPoly(Look L) {
  vec2 p = L.frag / (30.0 * uLookSize);
  p.x += p.y * 0.5;
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float tri = step(1.0, f.x + f.y);
  float id = lookHash(cell + tri * 13.7);
  float lq = lookBands(lookLight(L.normal), 6.0);
  vec3 h = lookHsv(L.colour);
  float v = clamp(0.35 + 0.65 * lq + (id - 0.5) * 0.28, 0.0, 1.0);
  vec3 c = lookRgb(fract(h.x + (id - 0.5) * 0.05), clamp(h.y * 1.1, 0.0, 1.0), v * (0.6 + 0.5 * h.z));
  return vec4(lookEasyEye(c, L, vec3(1.0)), L.alpha);
}

vec4 lookRisograph(Look L) {
  vec3 paper = lookPaper(vec3(0.97, 0.94, 0.86));
  vec3 pink = lookInk(vec3(1.0, 0.28, 0.5));
  vec3 blue = vec3(0.0, 0.45, 0.8);
  float s = uLookSize;
  float tone = clamp(lookLuma(L.colour) * 0.6 + lookLight(L.normal) * 0.5, 0.0, 1.0);
  float grain = lookHash(floor(L.frag / 1.5)) * 0.25;
  float a = lookDots(L.frag, 6.5 * s, 0.26, clamp(1.0 - tone + 0.15, 0.0, 1.0)) * (1.0 - grain);
  float b = lookDots(L.frag + vec2(5.0, -4.0) * s, 6.5 * s, 1.0, clamp(0.95 - tone * 1.1, 0.0, 1.0)) * (1.0 - grain);
  vec3 c = paper * mix(vec3(1.0), pink, a) * mix(vec3(1.0), blue, b);
  c = mix(c, blue, 0.5 * lookOutline(L, 2.0));
  return vec4(lookEasyEye(c, L, vec3(0.08, 0.1, 0.35)), L.alpha);
}

vec4 lookGlitch(Look L) {
  float t = floor(L.time * 12.0);
  vec3 c = L.colour;
  // Channel split from the shape: red leans left, blue leans right.
  float edge = 1.0 - smoothstep(0.0, 14.0 * uLookSize, lookEdgePx(L));
  c.r = mix(c.r, 1.0, clamp(edge * (0.5 - L.normal.x * 0.5), 0.0, 1.0) * 0.8);
  c.b = mix(c.b, 1.0, clamp(edge * (0.5 + L.normal.x * 0.5), 0.0, 1.0) * 0.8);
  c.g *= 1.0 - edge * 0.6;
  c *= vec3(1.0, 0.85, 1.2);
  c *= 0.78 + 0.22 * sin(L.screen.y * 1.6 + L.time * 6.0);
  float bar = step(0.9, lookHash(vec2(floor(L.screen.y / 9.0), t)));
  c = mix(c, c.bgr * 1.3, bar * 0.6);
  float a = L.alpha * (1.0 - 0.25 * step(0.95, lookHash(vec2(floor(L.screen.y / 4.0), t + 5.0))));
  return vec4(lookEasyEye(c, L, vec3(0.8, 1.0, 1.0)), a);
}

vec4 lookStainedGlass(Look L) {
  vec4 v = lookVoronoi(L.frag / (36.0 * uLookSize));
  float hu = fract(0.55 + lookHash(v.zw) * 0.9);
  float glow = lookLuma(L.colour) * 0.6 + lookLight(L.normal) * 0.6;
  vec3 jewel = lookRgb(hu, 0.85, clamp(0.35 + glow * 0.85, 0.0, 1.0));
  vec3 lead = vec3(0.04, 0.035, 0.05);
  vec3 c = mix(jewel, lead, 1.0 - smoothstep(0.02, 0.06, v.y));
  c = mix(c, lead, lookOutline(L, 5.0));
  return vec4(lookEasyEye(c, L, vec3(1.0, 0.97, 0.85)), L.alpha);
}

vec4 lookUkiyoe(Look L) {
  float l = clamp(lookLuma(L.colour) * 0.5 + lookLight(L.normal) * 0.6, 0.0, 1.0);
  vec3 indigo = vec3(0.12, 0.2, 0.38);
  vec3 blue = vec3(0.33, 0.5, 0.6);
  vec3 cream = vec3(0.92, 0.86, 0.7);
  vec3 c = l < 0.4 ? indigo : (l < 0.7 ? blue : cream);
  // Wave scales (seigaiha), in the darker tones.
  vec2 p = L.frag / (26.0 * uLookSize);
  vec2 q = vec2(fract(p.x + 0.5 * mod(floor(p.y), 2.0)) - 0.5, fract(p.y) - 0.5) * vec2(1.0, 1.2);
  float rings = abs(fract(length(q) * 3.0) - 0.5);
  float wave = (1.0 - smoothstep(0.04, 0.09, rings)) * step(l, 0.7);
  c = mix(c, c * 0.6 + 0.2 * cream, wave * 0.6);
  c *= 0.9 + 0.15 * lookFbm(L.frag * 0.8);
  c = mix(c, vec3(0.07, 0.06, 0.08), lookOutline(L, 3.5));
  return vec4(lookEasyEye(c, L, vec3(0.8, 0.2, 0.12)), L.alpha);
}

vec4 lookArtDeco(Look L) {
  vec3 gold = vec3(0.86, 0.66, 0.22);
  vec3 blk = vec3(0.04, 0.035, 0.03);
  float l = clamp(lookLight(L.normal) * 0.7 + lookLuma(L.colour) * 0.4, 0.0, 1.0);
  vec2 p = L.on / max(L.size, 0.01);
  float rays = abs(fract(atan(p.y, p.x) * 14.0 / 6.2832) - 0.5) * 2.0;
  float ray = 1.0 - smoothstep(l * 0.9 - 0.05, l * 0.9 + 0.05, rays);
  float rings = abs(fract(length(p) * 5.0 / uLookSize) - 0.5) * 2.0;
  float ring = (1.0 - smoothstep(0.1, 0.18, rings)) * step(0.45, l);
  float m = max(ray * step(0.2, l), ring);
  vec3 c = mix(blk, gold * (0.6 + 0.6 * l), m);
  c = mix(c, gold, lookOutline(L, 3.0));
  return vec4(lookEasyEye(c, L, vec3(1.0, 0.95, 0.7)), L.alpha);
}

vec4 lookBauhaus(Look L) {
  vec3 red = vec3(0.86, 0.1, 0.1);
  vec3 yel = vec3(1.0, 0.8, 0.05);
  vec3 blu = vec3(0.05, 0.25, 0.68);
  vec3 blk = vec3(0.05);
  float l = lookLight(L.normal);
  vec3 c = l > 0.62 ? yel : (l > 0.3 ? red : blu);
  vec2 p = L.on / max(L.size, 0.01);
  if (L.head < 0.5) c = p.x < 0.0 ? blu : red;
  // Geometric blocks: a black diagonal bar and a black half disc.
  float bar = step(abs((p.x + p.y) * 0.7071 - 0.2), 0.12) * L.head;
  float disc = step(length(p - vec2(0.45, -0.35)), 0.3) * step(p.y, -0.35) * L.head;
  c = mix(c, blk, max(bar, disc));
  float stripe = step(0.5, fract(L.bodyAt.y * 3.0 / uLookSize)) * (1.0 - L.head) * step(l, 0.5);
  c = mix(c, yel, stripe);
  c = mix(c, blk, lookOutline(L, 4.0));
  return vec4(lookEasyEye(c, L, vec3(1.0)), L.alpha);
}

vec4 lookVaporwave(Look L) {
  float s = uLookSize;
  float l = clamp(lookLight(L.normal) * 0.6 + lookLuma(L.colour) * 0.5, 0.0, 1.0);
  float y = clamp(L.on.y / max(L.size, 0.01) * 0.5 + 0.5, 0.0, 1.0);
  vec3 top = vec3(1.0, 0.45, 0.8);
  vec3 mid = vec3(0.7, 0.55, 1.0);
  vec3 bot = vec3(0.3, 0.9, 0.95);
  vec3 g = y > 0.5 ? mix(mid, top, (y - 0.5) * 2.0) : mix(bot, mid, y * 2.0);
  vec3 c = g * (0.55 + 0.6 * l);
  // Retro grid lines, 1.5 pixels wide every 22 pixels.
  vec2 gd = abs(fract(L.frag / (22.0 * s)) - 0.5) * 22.0 * s;
  float grid = 1.0 - smoothstep(9.5 * s, 11.0 * s, min(gd.x, gd.y));
  grid = 1.0 - smoothstep(0.0, 1.5 * s, 11.0 * s - max(gd.x, gd.y) + 0.0);
  grid = max(1.0 - smoothstep(0.5, 2.0, 11.0 * s - gd.x), 1.0 - smoothstep(0.5, 2.0, 11.0 * s - gd.y));
  c = mix(c, vec3(0.7, 1.0, 1.0), grid * 0.5 * L.alpha);
  float d = L.headDist;
  float halo = pow(clamp(1.0 - d / 0.35, 0.0, 1.0), 2.0) * (1.0 - L.alpha);
  c = mix(c, vec3(1.0, 0.5, 0.9), halo);
  c = mix(c, vec3(1.0, 0.9, 1.0), 0.5 * lookOutline(L, 2.0));
  return vec4(lookEasyEye(c, L, vec3(1.0)), max(L.alpha, halo * 0.55));
}

vec4 lookCyberpunk(Look L) {
  float l = lookLight(L.normal);
  vec3 c = vec3(0.04, 0.045, 0.09) + 0.08 * lookLuma(L.colour) * vec3(0.6, 0.5, 1.0) + 0.04 * l;
  float e = lookEdgePx(L);
  float rim = exp(-e / (5.0 * uLookSize));
  float glow = exp(-e / (22.0 * uLookSize));
  float side = clamp(L.on.x / max(L.size, 0.01) * 0.8 + L.normal.x * 0.8, -1.0, 1.0) * 0.5 + 0.5;
  vec3 neon = mix(vec3(1.0, 0.1, 0.65), vec3(0.1, 0.95, 1.0), side);
  c += neon * (rim * 1.2 + glow * 0.35);
  c *= 0.9 + 0.1 * sin(L.frag.y * 2.2);
  float d = L.headDist / L.px;
  float halo = (1.0 - L.alpha) * (1.0 - smoothstep(0.0, 18.0 * uLookSize, d));
  c = mix(neon, c, smoothstep(0.0, 0.5, L.alpha));
  return vec4(lookEasyEye(c, L, vec3(0.7, 1.0, 1.0)), max(L.alpha, halo * 0.6));
}

vec4 lookFauvism(Look L) {
  vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * L.frag;
  float brush = lookFbm(q * vec2(0.04, 0.14) / uLookSize);
  float l = clamp(lookLight(L.normal) * 0.7 + lookLuma(L.colour) * 0.4 + (brush - 0.5) * 0.7, 0.0, 1.0);
  vec3 lit = vec3(1.0, 0.6, 0.1);
  vec3 mid = vec3(0.95, 0.12, 0.45);
  vec3 sh = vec3(0.05, 0.5, 0.45);
  vec3 dk = vec3(0.2, 0.1, 0.65);
  vec3 c = l > 0.55 ? mix(mid, lit, smoothstep(0.55, 0.7, l)) : mix(sh, mid, smoothstep(0.3, 0.45, l));
  c = mix(dk, c, smoothstep(0.12, 0.28, l));
  c *= 0.85 + 0.3 * lookNoise(q * 0.5);
  float rough = lookFbm(L.frag * 0.12) * 6.0;
  float ol = 1.0 - smoothstep(2.0, 4.0 + rough * 0.5, lookEdgePx(L));
  c = mix(c, vec3(0.1, 0.1, 0.5), ol);
  return vec4(lookEasyEye(c, L, vec3(1.0, 1.0, 0.8)), L.alpha);
}

vec4 lookOpArt(Look L) {
  float l = clamp(lookLuma(L.colour) * 0.5 + lookLight(L.normal) * 0.6, 0.0, 1.0);
  float u = L.head > 0.5 ? L.on.y / max(L.size, 0.01) : L.bodyAt.y / max(L.size, 0.01);
  // The stripes bend round the form.
  float phase = u * 7.0 / uLookSize + L.normal.x * 2.2 + L.normal.y * 1.4 * L.head;
  float f = abs(fract(phase) - 0.5) * 2.0;
  float w = clamp(0.8 - l * 0.7, 0.12, 0.8);
  vec3 c = vec3(smoothstep(w - 0.06, w + 0.06, f));
  c = mix(c, vec3(0.0), lookOutline(L, 3.0));
  // A black ring and a white core, so the eyes read over the stripes.
  c = mix(c, vec3(0.0), smoothstep(0.02, 0.2, L.eye));
  c = mix(c, vec3(1.0), smoothstep(0.55, 0.95, L.eye));
  return vec4(c, L.alpha);
}

vec4 lookEasy(float id, Look L) {
  if (id < 1.5) return lookAnime(L);
  if (id < 2.5) return lookFlatVector(L);
  if (id < 3.5) return lookPixel(L);
  if (id < 4.5) return lookPopArt(L);
  if (id < 5.5) return lookMinimal(L);
  if (id < 6.5) return lookPointillism(L);
  if (id < 7.5) return lookLowPoly(L);
  if (id < 8.5) return lookRisograph(L);
  if (id < 9.5) return lookGlitch(L);
  if (id < 10.5) return lookStainedGlass(L);
  if (id < 11.5) return lookUkiyoe(L);
  if (id < 12.5) return lookArtDeco(L);
  if (id < 13.5) return lookBauhaus(L);
  if (id < 14.5) return lookVaporwave(L);
  if (id < 15.5) return lookCyberpunk(L);
  if (id < 16.5) return lookFauvism(L);
  if (id < 17.5) return lookOpArt(L);
  return vec4(L.colour, L.alpha);
}
`;
