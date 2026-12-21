// The paint looks. Each has a number (see paint.ts) and is drawn by lookPainted below.
// coordPaint may move a pixel to a coarser grid before the figure is drawn (byzantine tiles do).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const PAINT_GLSL = /* glsl */ `
vec2 coordPaint(float id, vec2 frag) {
  // Byzantine: every tile of gold is one flat colour, so the figure is read once per tile.
  if (abs(id - 39.0) < 0.5) {
    float s = 8.0 * uLookSize;
    return floor(frag / s) * s + s * 0.5;
  }
  return frag;
}

vec2 lookPtDir(float a) { return vec2(cos(a), sin(a)); }

// 30 watercolor: pale wash, pigment pooled darker at the edge, paper glow, granulation.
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

// 31 gouache: matte opaque flat shapes, muted cosy palette, light brush grain.
vec4 lookPtGouache(Look L) {
  vec3 h = lookHsv(L.colour);
  float v = mix(lookBands(h.z, 5.0), h.z, 0.25);
  float s = h.y * 0.62;
  vec3 c = lookRgb(h.x, s, 0.25 + 0.7 * v);
  c = mix(c, vec3(0.78, 0.7, 0.6), 0.18);
  float stroke = lookNoise(vec2(L.frag.x / (22.0 * uLookSize), L.frag.y / (2.2 * uLookSize)));
  c *= 0.95 + 0.08 * stroke;
  return vec4(c, L.alpha);
}

// 32 impasto: thick oil strokes in patches, lit by the upper left so the ridges stand out.
float lookPtImpastoHeight(vec2 frag, float z) {
  vec2 wf = frag + 18.0 * z * vec2(lookNoise(frag / (40.0 * z)), lookNoise(frag / (40.0 * z) + 5.0));
  vec2 cell = floor(wf / (34.0 * z));
  vec2 d = lookPtDir(lookHash(cell) * 3.14159);
  vec2 q = vec2(dot(frag, d), dot(frag, vec2(-d.y, d.x))) / z;
  vec2 f = fract(wf / (34.0 * z)) - 0.5;
  float ridge = lookNoise(vec2(q.x / 26.0, q.y / 3.2));
  return ridge + 0.25 * (1.0 - 4.0 * dot(f, f)) + 0.4 * lookNoise(frag / (7.0 * z));
}
vec4 lookPtImpasto(Look L) {
  float z = uLookSize;
  float h0 = lookPtImpastoHeight(L.frag, z);
  float hx = lookPtImpastoHeight(L.frag + vec2(1.5, 0.0), z);
  float hy = lookPtImpastoHeight(L.frag + vec2(0.0, 1.5), z);
  vec2 g = vec2(hx - h0, hy - h0) / 1.5;
  float relief = dot(g, vec2(-0.7, 0.7)) * 7.0;
  vec3 c = lookPosterize(L.colour, 7.0) * 1.05;
  vec3 hsv = lookHsv(c);
  c = lookRgb(hsv.x, min(1.0, hsv.y * 1.2), hsv.z);
  c = c * (0.88 + 0.12 * h0) + relief * 0.35;
  c *= 0.95 + 0.15 * lookNoise(L.frag / (z * 3.0));
  return vec4(clamp(c, 0.0, 1.0), L.alpha);
}

// 33 impressionism: short broken dabs of light colour that shimmer.
vec4 lookPtImpressionism(Look L) {
  float z = uLookSize;
  vec2 q = L.frag / (13.0 * z);
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  vec4 vo = lookVoronoi(r * q * vec2(1.0, 2.2));
  float hh = lookHash(vo.zw);
  float h2 = lookHash(vo.zw + 7.0);
  vec3 hsv = lookHsv(L.colour);
  float hue = hsv.x + (hh - 0.5) * 0.28;
  float sat = clamp(hsv.y * 0.85 + 0.12, 0.0, 1.0);
  float val = clamp(0.35 + 0.7 * hsv.z + (h2 - 0.5) * 0.28, 0.0, 1.0);
  val += 0.06 * sin(L.time * 2.0 + hh * 20.0);
  vec3 c = lookRgb(hue, sat, val);
  c = mix(c, vec3(1.0, 0.97, 0.88), 0.12);
  float gap = smoothstep(0.0, 0.05, vo.y);
  c = mix(c * 0.9 + vec3(0.06, 0.05, 0.08), c, gap);
  return vec4(c, L.alpha);
}

// 34 post-impressionism: swirling flow strokes, saturated blues and yellows.
vec4 lookPtPost(Look L) {
  float z = uLookSize;
  vec2 q = L.frag / (95.0 * z);
  float w = lookFbm(q * 0.8) * 3.0 + 0.25 * lookNoise(L.frag / (9.0 * z));
  float t = w * 4.5 + length(L.on) * 4.0;
  float st = fract(t);
  float line = smoothstep(0.0, 0.18, st) * (1.0 - smoothstep(0.82, 1.0, st));
  vec3 hsv = lookHsv(L.colour);
  float hue = 0.58 + 0.12 * floor(mod(floor(t), 2.0)) * 0.0 + (st - 0.5) * 0.05 + (mod(floor(t), 3.0) - 1.0) * 0.1;
  float val = clamp(hsv.z * (0.7 + 0.5 * st) + 0.1, 0.0, 1.0);
  vec3 c = lookRgb(hue, clamp(hsv.y * 1.2 + 0.25, 0.0, 1.0), val);
  c = mix(vec3(0.05, 0.08, 0.3), c, 0.15 + 0.85 * line);
  return vec4(c, L.alpha);
}

// 35 expressionism: harsh shifted colour, angular shards, raw black lines.
vec4 lookPtExpressionism(Look L) {
  float z = uLookSize;
  vec2 wq = L.frag + 14.0 * z * (vec2(lookNoise(L.frag / (18.0 * z)), lookNoise(L.frag / (18.0 * z) + 7.0)) - 0.5);
  vec4 vo = lookVoronoi(wq / (34.0 * z));
  float hh = lookHash(vo.zw);
  vec3 hsv = lookHsv(L.colour);
  float v = lookBands(clamp((hsv.z - 0.5) * 1.8 + 0.5, 0.0, 1.0), 3.0);
  float hue = fract(0.0 + hh * 0.22 + (hh > 0.7 ? 0.62 : 0.0));
  vec3 c = lookRgb(hue, 1.0, 0.25 + 0.8 * v);
  float slash = lookHatch(L.frag, 11.0 * z, 0.9 + hh * 1.5, 0.22);
  c = mix(c, vec3(0.05, 0.0, 0.05), slash * 0.55 * step(0.45, hh));
  float edge = 1.0 - smoothstep(0.02, 0.07, vo.y);
  c = mix(c, vec3(0.04, 0.0, 0.03), edge);
  c = mix(c, vec3(0.04), lookOutline(L, 5.0));
  return vec4(c, L.alpha);
}

// 36 baroque: one warm light from the upper left, deep shadow, dark halo.
vec4 lookPtBaroque(Look L) {
  float lg = lookLight(L.normal);
  float lit = pow(lg, 2.2);
  vec3 warm = vec3(1.0, 0.82, 0.55);
  vec3 c = L.colour * (0.04 + 1.5 * lit) * warm;
  c = mix(c, vec3(0.03, 0.02, 0.015), (1.0 - lit) * 0.55 * smoothstep(0.7, 0.0, lit));
  c += warm * pow(lg, 8.0) * 0.12;
  c *= 0.93 + 0.1 * lookNoise(L.frag / (3.0 * uLookSize));
  float d = L.headDist;
  float halo = (1.0 - smoothstep(0.0, 0.07, d)) * 0.7;
  vec3 out_ = mix(vec3(0.02, 0.012, 0.01), c, L.alpha);
  return vec4(out_, max(L.alpha, halo));
}

// 37 rococo: soft pastels, pink and mint, gold scalloped frill shimmer.
vec4 lookPtRococo(Look L) {
  float z = uLookSize;
  vec3 hsv = lookHsv(L.colour);
  vec3 c = lookRgb(hsv.x, hsv.y * 0.7 + 0.1, 0.72 + 0.28 * hsv.z);
  vec3 tint = mix(vec3(1.0, 0.8, 0.86), vec3(0.78, 0.96, 0.88), smoothstep(0.35, 0.65, lookFbm(L.frag / (110.0 * z))));
  c = mix(c, tint * (0.8 + 0.2 * hsv.z), 0.4);
  float e = lookEdgePx(L);
  float scallop = 6.0 * z + 2.5 * z * abs(sin(dot(L.frag, vec2(0.7, 0.5)) / (4.0 * z)));
  float gold = 1.0 - smoothstep(0.8, 1.8, abs(e - scallop));
  vec3 g = vec3(0.95, 0.78, 0.4) + 0.2 * sin(L.time * 2.0 + dot(L.frag, vec2(0.05)));
  vec2 sc = floor(L.frag / (14.0 * z));
  float tw = step(0.93, lookHash(sc)) * (0.5 + 0.5 * sin(L.time * 3.0 + lookHash(sc + 3.0) * 6.0));
  c = mix(c, g, gold);
  c = mix(c, vec3(1.0, 0.95, 0.7), tw * 0.8 * (1.0 - L.eye));
  return vec4(c, L.alpha);
}

// 38 gothic: illuminated manuscript. Deep jewel colours, gold leaf edge and vines.
vec4 lookPtGothic(Look L) {
  float z = uLookSize;
  float l = lookLight(L.normal) * 0.95;
  vec3 c = mix(vec3(0.05, 0.07, 0.3), vec3(0.62, 0.08, 0.15), smoothstep(0.1, 0.4, l));
  c = mix(c, vec3(0.08, 0.38, 0.28), smoothstep(0.4, 0.55, l) * (1.0 - smoothstep(0.55, 0.65, l)));
  c = mix(c, vec3(0.93, 0.74, 0.28), smoothstep(0.62, 0.78, l));
  c = mix(c, vec3(0.97, 0.9, 0.7), smoothstep(0.9, 1.0, l));
  vec2 u = L.frag / (34.0 * z);
  float vine = abs(sin(u.y * 3.0 + sin(u.x * 2.0) * 1.6)) ;
  float vl = 1.0 - smoothstep(0.05, 0.14, vine);
  vec2 cell = fract(u * vec2(1.0, 1.0)) - 0.5;
  float leaf = step(0.8, lookHash(floor(u))) * (1.0 - smoothstep(0.12, 0.18, length(cell)));
  vec3 gold = vec3(0.95, 0.76, 0.3) * (0.85 + 0.25 * lookNoise(L.frag / 3.0));
  c = mix(c, gold, max(vl * 0.75, leaf) * step(l, 0.7));
  c = mix(c, gold, lookOutline(L, 4.0 * z));
  return vec4(c, L.alpha);
}

// 39 byzantine: gold mosaic tiles (the figure is read once per tile, see coordPaint).
vec4 lookPtByzantine(Look L) {
  float s = 8.0 * uLookSize;
  vec2 cell = floor(L.frag / s);
  vec2 f = fract(L.frag / s) - 0.5;
  float l = lookLuma(L.colour);
  float hh = lookHash(cell);
  vec3 jewel = lookRgb(fract(0.55 + floor(hh * 4.0) * 0.17), 0.8, 0.55);
  vec3 gold = vec3(0.92, 0.7, 0.2) * (0.8 + 0.4 * lookHash(cell + 5.0));
  vec3 c = mix(jewel * 0.45, jewel, smoothstep(0.1, 0.35, l));
  c = mix(c, gold, smoothstep(0.4, 0.6, l));
  c = mix(c, vec3(0.96, 0.9, 0.75), smoothstep(0.85, 0.97, l));
  float grout = max(abs(f.x), abs(f.y));
  float bevel = smoothstep(0.34, 0.46, grout);
  c = mix(c, vec3(0.1, 0.07, 0.05), bevel);
  c += 0.12 * step(f.y, -f.x) * (1.0 - bevel) * (hh - 0.3);
  return vec4(c, L.alpha);
}

// 40 claymation: soft matte lumpy clay with thumbprint ridges.
vec4 lookPtClay(Look L) {
  float z = uLookSize;
  vec3 hsv = lookHsv(L.colour);
  vec3 base = lookRgb(hsv.x, clamp(hsv.y * 1.1 + 0.15, 0.0, 1.0), 0.55 + 0.4 * hsv.z);
  float lump = lookFbm(L.frag / (26.0 * z)) - 0.5;
  vec3 n = normalize(L.normal + vec3(lump * 0.7, lump * 0.5, 0.0));
  float diff = 0.45 + 0.6 * lookLight(n);
  vec4 vo = lookVoronoi(L.frag / (60.0 * z));
  float ridge = sin(vo.x * 38.0 / 1.0 + lookNoise(L.frag / (9.0 * z)) * 3.0);
  float print = smoothstep(0.55, 0.0, vo.x) * ridge;
  vec3 c = base * diff * (1.0 + 0.06 * print);
  c += vec3(1.0, 0.85, 0.7) * pow(1.0 - L.facing, 2.0) * 0.1;
  c = mix(c, vec3(lookLuma(c)), -0.05);
  return vec4(c, L.alpha);
}

// 41 cubism: flat angular planes seen from different sides, ochre grey blue.
vec4 lookPtCubism(Look L) {
  float z = uLookSize;
  vec4 vo = lookVoronoi(L.frag / (62.0 * z));
  float hh = lookHash(vo.zw);
  float h2 = lookHash(vo.zw + 9.0);
  float l = lookLuma(L.colour);
  vec3 tint = hh < 0.33 ? vec3(0.82, 0.64, 0.36) : (hh < 0.66 ? vec3(0.55, 0.57, 0.6) : vec3(0.32, 0.42, 0.55));
  vec2 dv = vec2(cos(h2 * 6.28), sin(h2 * 6.28));
  vec2 rel = L.frag / (62.0 * z);
  float shade = 0.55 + 0.7 * l + 0.2 * dot(fract(rel) - 0.5, dv);
  vec3 c = tint * shade;
  float edge = 1.0 - smoothstep(0.015, 0.045, vo.y);
  c = mix(c, vec3(0.12, 0.1, 0.09), edge * 0.85);
  return vec4(c, L.alpha);
}

// 42 futurism: speed. Echo contours, motion lines, a trail streaking off to the left.
vec4 lookPtFuturism(Look L) {
  float z = uLookSize;
  float e = lookEdgePx(L);
  float echo = smoothstep(0.35, 0.5, abs(fract(e / (16.0 * z)) - 0.5));
  float l = lookLuma(L.colour);
  vec3 c = mix(vec3(0.15, 0.1, 0.35), vec3(0.95, 0.35, 0.1), smoothstep(0.15, 0.5, l));
  c = mix(c, vec3(1.0, 0.85, 0.35), smoothstep(0.55, 0.85, l));
  c = mix(c, vec3(1.0), smoothstep(0.9, 1.0, l));
  float rowi = floor(L.screen.y / (5.0 * z));
  float run = step(0.55, lookNoise(vec2((L.screen.x + L.time * 160.0 * lookHash(vec2(rowi, 1.0))) / (110.0 * z), rowi)));
  float line = (1.0 - smoothstep(0.3, 0.5, abs(fract(L.screen.y / (5.0 * z)) - 0.5))) * run;
  c = mix(c, vec3(0.1, 0.05, 0.25), echo * 0.6 * L.alpha);
  c = mix(c, vec3(1.0, 0.9, 0.6), line * 0.55 * L.alpha);
  float d = min(L.headDist, max(L.bodyDist, 0.0));
  float tail = line * (1.0 - smoothstep(0.0, 0.07, d)) * 0.9;
  float ring = (1.0 - smoothstep(0.0, 0.06, abs(fract(d * 70.0) - 0.5) - 0.36)) * (1.0 - smoothstep(0.0, 0.08, d)) * 0.7;
  vec3 outc = mix(vec3(0.95, 0.4, 0.15), vec3(0.3, 0.2, 0.7), smoothstep(0.0, 0.07, d));
  return vec4(mix(outc, c, L.alpha), max(L.alpha, max(tail, ring)));
}

// 43 collage: layered cut and torn paper in different colours and patterns, torn white edges.
vec4 lookPtCollage(Look L) {
  float z = uLookSize;
  vec2 warp = vec2(lookNoise(L.frag / (7.0 * z)), lookNoise(L.frag / (7.0 * z) + 31.0)) - 0.5;
  vec4 vo = lookVoronoi(L.frag / (58.0 * z) + warp * 0.28);
  float hh = lookHash(vo.zw);
  float h2 = lookHash(vo.zw + 4.0);
  float l = lookLuma(L.colour);
  vec3 hsv = lookHsv(L.colour);
  vec3 paper = lookRgb(fract(hsv.x + hh), 0.35 + 0.5 * h2, 0.55 + 0.4 * l);
  float k = floor(hh * 4.0);
  vec2 pf = L.frag / z;
  if (k < 1.0) paper = mix(paper, paper * 0.5, lookHatch(pf, 9.0, 0.8 + h2, 0.25));
  else if (k < 2.0) paper = mix(paper, vec3(1.0, 0.95, 0.85), lookDots(pf, 11.0, 0.3, 0.45));
  else if (k < 3.0) paper = mix(paper, vec3(0.9, 0.88, 0.8), 0.55 * step(0.5, lookHash(floor(pf / 3.0))) * step(0.4, lookHash(vo.zw + 2.0)));
  paper *= 0.95 + 0.1 * lookNoise(pf / 2.0);
  float torn = 0.05 + 0.04 * lookNoise(L.frag / (3.0 * z));
  float rim = 1.0 - smoothstep(torn, torn + 0.03, vo.y);
  float shadow = 1.0 - smoothstep(torn + 0.03, torn + 0.14, vo.y);
  vec3 c = mix(paper * (1.0 - 0.18 * shadow), vec3(0.97, 0.95, 0.9), rim);
  return vec4(c, L.alpha);
}

// 44 constructivism: flat red, black and cream with bold diagonals.
vec4 lookPtConstructivism(Look L) {
  float z = uLookSize;
  float l = lookLight(L.normal);
  vec3 red = vec3(0.82, 0.08, 0.06);
  vec3 black = vec3(0.07, 0.06, 0.06);
  vec3 cream = vec3(0.93, 0.87, 0.72);
  vec3 c = l < 0.3 ? black : (l < 0.65 ? red : cream);
  float s = fract(dot(L.frag, vec2(0.8, 0.6)) / (210.0 * z));
  float wedge = smoothstep(0.58, 0.6, s) * (1.0 - smoothstep(0.8, 0.82, s));
  c = wedge > 0.5 ? (l > 0.65 ? red : (l > 0.3 ? black : cream)) : c;
  float thin = smoothstep(0.46, 0.49, abs(fract(dot(L.frag, vec2(-0.6, 0.8)) / (70.0 * z)) - 0.5));
  c = mix(c, black, thin * 0.9 * step(0.3, l));
  c = mix(c, black, lookOutline(L, 3.0));
  return vec4(c, L.alpha);
}

// 45 art nouveau: flowing contour whiplash lines, muted ornament colours, flowers.
vec4 lookPtNouveau(Look L) {
  float z = uLookSize;
  float l = lookLuma(L.colour);
  vec3 hsv = lookHsv(L.colour);
  vec3 c = lookRgb(hsv.x, 0.35, 0.35 + 0.5 * lookBands(hsv.z, 5.0));
  c = mix(c, vec3(0.62, 0.66, 0.45), 0.25);
  c = mix(c, vec3(0.93, 0.85, 0.68), smoothstep(0.7, 1.0, l) * 0.8);
  float e = lookEdgePx(L);
  float w = e / (46.0 * z) + 0.35 * lookFbm(L.frag / (120.0 * z)) + 0.1 * sin(L.frag.x / (40.0 * z));
  float flow = 1.0 - smoothstep(0.02, 0.05, abs(fract(w * 2.5) - 0.5) * 0.4 - 0.0);
  float fl = 1.0 - smoothstep(0.03, 0.07, abs(fract(w * 2.5) - 0.5));
  c = mix(c, vec3(0.28, 0.2, 0.14), fl * 0.75);
  vec2 u = L.frag / (96.0 * z);
  vec2 cell = floor(u);
  vec2 f = fract(u) - 0.5 - (lookHash2(cell) - 0.5) * 0.3;
  float ang = atan(f.y, f.x);
  float r = length(f);
  float petals = step(0.55, lookHash(cell + 9.0)) * (1.0 - smoothstep(0.0, 0.02, r - (0.1 + 0.07 * cos(5.0 * ang))));
  c = mix(c, vec3(0.88, 0.62, 0.58), petals * 0.8);
  c = mix(c, vec3(0.85, 0.7, 0.3), step(0.55, lookHash(cell + 9.0)) * (1.0 - smoothstep(0.03, 0.045, r)));
  c = mix(c, vec3(0.2, 0.15, 0.1), lookOutline(L, 3.0));
  return vec4(c, L.alpha);
}

// 46 steampunk: brass and copper, brushed metal, rivets, engraved gears.
vec4 lookPtSteampunk(Look L) {
  float z = uLookSize;
  float l = lookLuma(L.colour);
  vec3 c = mix(vec3(0.1, 0.05, 0.03), vec3(0.62, 0.32, 0.14), smoothstep(0.0, 0.35, l));
  c = mix(c, vec3(0.85, 0.65, 0.28), smoothstep(0.3, 0.7, l));
  c = mix(c, vec3(1.0, 0.92, 0.65), smoothstep(0.75, 1.0, l));
  float brush = lookNoise(vec2(L.frag.x / (60.0 * z), L.frag.y / (1.1 * z)));
  c *= 0.85 + 0.25 * brush;
  c += vec3(1.0, 0.9, 0.7) * pow(lookLight(L.normal), 14.0) * 0.5;
  vec2 u = L.frag / (112.0 * z);
  vec2 cell = floor(u);
  vec2 f = fract(u) - 0.5;
  float r = length(f);
  float teeth = step(0.0, sin(atan(f.y, f.x) * 9.0));
  float ring = 1.0 - smoothstep(0.0, 0.015, abs(r - (0.3 + 0.04 * teeth)));
  float hub = 1.0 - smoothstep(0.0, 0.015, abs(r - 0.07));
  float spoke = 1.0 - smoothstep(0.0, 0.012, abs(sin(atan(f.y, f.x) * 3.0) * r)) ;
  float g = max(ring, max(hub, spoke * step(r, 0.28) * step(0.07, r))) * step(0.5, lookHash(cell + 1.0));
  c = mix(c, c * 0.35, g * 0.8);
  vec2 rv = fract(L.frag / (30.0 * z)) - 0.5;
  float rivet = 1.0 - smoothstep(0.17, 0.22, length(rv));
  float rl = rivet * (0.8 + 0.8 * dot(normalize(rv + 0.001), vec2(-0.7, 0.7)) * length(rv) * 4.0);
  c = mix(c, c * 1.25 * rl + 0.05, rivet * 0.8);
  c = mix(c, vec3(0.12, 0.06, 0.03), lookOutline(L, 3.0));
  return vec4(c, L.alpha);
}

// 47 street art: bold stencil colours, soft spray edges, speckled overspray, drips.
vec4 lookPtStreet(Look L) {
  float z = uLookSize;
  float l = lookLuma(L.colour);
  vec3 hsv = lookHsv(L.colour);
  vec3 c = l < 0.3 ? vec3(0.08, 0.06, 0.12) : (l < 0.55 ? vec3(0.95, 0.1, 0.5) : (l < 0.8 ? vec3(0.1, 0.8, 0.95) : vec3(1.0, 0.9, 0.2)));
  c = mix(c, c * 0.8, 0.5 * lookFbm(L.frag / (14.0 * z)));
  float e = lookEdgePx(L);
  float soft = smoothstep(0.0, 9.0 * z, e + 3.0 * (lookNoise(L.frag / (2.0 * z)) - 0.5));
  float colX = floor(L.frag.x / (11.0 * z));
  float hh = lookHash(vec2(colX, 3.0));
  float run = step(0.84, hh) * smoothstep(0.0, 0.5, fract(L.frag.x / (11.0 * z))) * (1.0 - smoothstep(0.5, 1.0, fract(L.frag.x / (11.0 * z))));
  float yy = L.frag.y / (z * 160.0);
  float drip = run * step(0.0, 0.0 + fract(yy * 0.5 + hh) - 0.2) * smoothstep(0.5, 0.55, fract(yy * 0.5 + hh));
  c = mix(c, vec3(0.95, 0.1, 0.5) * 0.75, drip * 0.6 * L.alpha);
  float a = L.alpha * (0.35 + 0.65 * soft);
  float d = L.headDist;
  float speck = step(1.0 - 0.28 * exp(-d * 6.0), lookHash(floor(L.frag / (1.5 * z)))) * (1.0 - L.alpha) * step(d, 0.8);
  c = mix(vec3(0.95, 0.1, 0.5), c, L.alpha);
  return vec4(c, max(a, speck * 0.85));
}

// 48 isometric: three flat tones by which way the surface faces, clean edges.
vec4 lookPtIsometric(Look L) {
  vec3 hsv = lookHsv(L.colour);
  vec3 n = normalize(L.normal);
  float tone = n.y > 0.2 ? 1.12 : (n.x < 0.0 ? 0.82 : 0.55);
  float ink = clamp(0.35 + 0.55 * lookBands(hsv.z, 3.0), 0.0, 1.0);
  vec3 c = lookRgb(hsv.x, clamp(hsv.y * 0.9, 0.0, 1.0), min(1.0, ink * tone + 0.12));
  float eyec = 1.0 - L.eye;
  float ledge = 1.0 - smoothstep(0.5, 1.5, abs(abs(n.y) - 0.4) / max(L.px * 40.0, 0.001));
  c = mix(c, c * 1.1 + 0.05, ledge * 0.0);
  c = mix(c, vec3(0.1, 0.12, 0.18), lookOutline(L, 2.0) * eyec);
  return vec4(c, L.alpha);
}

vec4 lookPainted(float id, Look L) {
  vec4 o;
  if (id < 30.5) o = lookPtWatercolor(L);
  else if (id < 31.5) o = lookPtGouache(L);
  else if (id < 32.5) o = lookPtImpasto(L);
  else if (id < 33.5) o = lookPtImpressionism(L);
  else if (id < 34.5) o = lookPtPost(L);
  else if (id < 35.5) o = lookPtExpressionism(L);
  else if (id < 36.5) o = lookPtBaroque(L);
  else if (id < 37.5) o = lookPtRococo(L);
  else if (id < 38.5) o = lookPtGothic(L);
  else if (id < 39.5) o = lookPtByzantine(L);
  else if (id < 40.5) o = lookPtClay(L);
  else if (id < 41.5) o = lookPtCubism(L);
  else if (id < 42.5) o = lookPtFuturism(L);
  else if (id < 43.5) o = lookPtCollage(L);
  else if (id < 44.5) o = lookPtConstructivism(L);
  else if (id < 45.5) o = lookPtNouveau(L);
  else if (id < 46.5) o = lookPtSteampunk(L);
  else if (id < 47.5) o = lookPtStreet(L);
  else o = lookPtIsometric(L);
  // The eyes stay readable whatever the paint does.
  o.rgb = mix(o.rgb, L.colour, L.eye * 0.9);
  return o;
}
`;
