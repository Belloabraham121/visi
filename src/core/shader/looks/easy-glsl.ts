// Active easy looks (anime=1, pixel=3, risograph=8).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const EASY_GLSL = /* glsl */ `
vec2 coordEasy(float id, vec2 frag) {
  if (abs(id - 3.0) < 0.5) {
    float n = max(2.0, floor(8.0 * uLookSize + 0.5));
    return floor(frag / n) * n + n * 0.5;
  }
  return frag;
}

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

vec4 lookPixel(Look L) {
  vec3 h = lookHsv(L.colour);
  vec3 c = lookPosterize(lookRgb(h.x, clamp(h.y * 1.5 + 0.2, 0.0, 1.0), 0.4 + 0.6 * lookBands(lookLight(L.normal), 3.0)), 4.0);
  float a = step(0.5, L.alpha);
  return vec4(lookEasyEye(c, L, vec3(1.0)), a);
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

vec4 lookEasy(float id, Look L) {
  if (id < 1.5) return lookAnime(L);
  if (abs(id - 3.0) < 0.5) return lookPixel(L);
  if (abs(id - 8.0) < 0.5) return lookRisograph(L);
  return vec4(L.colour, L.alpha);
}
`;
