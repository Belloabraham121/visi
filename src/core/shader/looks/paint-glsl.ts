// Active paint looks (watercolor=30, claymation=40).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const PAINT_GLSL = /* glsl */ `
vec2 coordPaint(float id, vec2 frag) { return frag; }

vec4 lookPtWatercolor(Look L) {
  float z = uLookSize;
  float bloom = lookFbm(L.frag / (70.0 * z));
  float grain = lookNoise(L.frag / (1.6 * z));
  float e = lookEdgePx(L);
  float pool = exp(-e / (7.0 * z));
  vec3 c = L.colour;
  vec3 hs = lookHsv(c);
  c = lookRgb(hs.x + (bloom - 0.5) * 0.25, clamp(hs.y * 1.6 + 0.3, 0.0, 1.0), hs.z);
  vec3 wash = mix(vec3(1.0), c, 0.35 + 0.65 * bloom);
  wash = mix(wash, wash * wash * vec3(0.7, 0.75, 0.95), pool * 0.9);
  wash *= 0.93 + 0.12 * grain;
  float glow = pow(L.facing, 2.0) * 0.18;
  wash = mix(wash, vec3(1.0, 0.99, 0.96), glow * (1.0 - L.eye));
  float a = L.alpha * (0.8 + 0.2 * smoothstep(0.0, 0.5, bloom + pool));
  return vec4(wash, a);
}

vec4 lookPtClay(Look L) {
  float z = uLookSize;
  vec3 hsv = lookHsv(L.colour);
  vec3 base = lookRgb(hsv.x, clamp(hsv.y * 1.1 + 0.15, 0.0, 1.0), 0.55 + 0.4 * hsv.z);
  float lump = lookFbm(L.frag / (26.0 * z)) - 0.5;
  vec3 n = normalize(L.normal + vec3(lump * 0.7, lump * 0.5, 0.0));
  float diff = 0.45 + 0.6 * lookLight(n);
  vec4 vo = lookVoronoi(L.frag / (60.0 * z));
  float ridge = sin(vo.x * 38.0 + lookNoise(L.frag / (9.0 * z)) * 3.0);
  float print = smoothstep(0.55, 0.0, vo.x) * ridge;
  vec3 c = base * diff * (1.0 + 0.06 * print);
  c += vec3(1.0, 0.85, 0.7) * pow(1.0 - L.facing, 2.0) * 0.1;
  c = mix(c, vec3(lookLuma(c)), -0.05);
  return vec4(c, L.alpha);
}

vec4 lookPainted(float id, Look L) {
  vec4 o;
  if (id < 30.5) o = lookPtWatercolor(L);
  else if (abs(id - 40.0) < 0.5) o = lookPtClay(L);
  else return vec4(L.colour, L.alpha);
  o.rgb = mix(o.rgb, L.colour, L.eye * 0.9);
  return o;
}
`;
