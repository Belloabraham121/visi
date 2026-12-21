// The art styles ("looks"): what every look can read about a pixel, the helpers they share, and the switch
// that picks one. Each tier of looks lives in its own file and fills in one function of its own. A look takes
// the pixel the figure drew and repaints it. No React, no DOM.
import { EASY_GLSL } from "./easy-glsl.ts";
import { OUTLINE_GLSL } from "./outline-glsl.ts";
import { PAINT_GLSL } from "./paint-glsl.ts";

/** Uniforms and helpers every look may use. Comes before the figure's own code, so the figure can call the hooks. */
export const LOOK_HEAD = /* glsl */ `
uniform float uLook;        // which look: 0 none, 1 to 19 easy, 20 to 29 outline, 30 to 59 paint
uniform float uLookAmount;  // 0 the figure as it is, 1 the look in full
uniform float uLookSize;    // a look's own size (cells, dots, lines) times this. 1 is the look's default
uniform vec3 uLookInk;      // a colour the person picked: lines, ink, the first print colour. Read when uLookOwn.x is 1
uniform vec3 uLookPaper;    // a second colour: paper, background, the second print colour. Read when uLookOwn.y is 1
uniform vec2 uLookOwn;      // 1 where the person picked uLookInk and uLookPaper
`;

/** Shared helpers and the Look record. Comes after the figure's globals, before main. */
export const LOOK_TOOLS = /* glsl */ `
// What a look knows about one pixel.
struct Look {
  vec3 paint;     // the figure's colour, premultiplied by alpha
  float alpha;    // 0 outside the figure, 1 inside
  vec3 colour;    // the figure's colour, not premultiplied
  vec2 frag;      // where the pixel is on the figure's own surface, in pixels: patterns read here move with the figure
  vec2 screen;    // the pixel, in window pixels (gl_FragCoord.xy): for what belongs to the screen, such as scanlines
  vec2 res;       // the window, in pixels
  float px;       // one pixel, in figure units
  vec2 p;         // where the pixel is on the figure, in figure units. The head's middle is near 0
  vec2 on;        // where the pixel is on the figure's own surface, in units: on the head from its middle, turning with it
  vec3 normal;    // which way the surface faces the viewer, as seen on screen. z is towards the viewer
  float facing;   // 1 facing the viewer, 0 at the silhouette
  float head;     // how much of this pixel is the head, 0 to 1
  float body;     // how much is the body, 0 to 1
  float headDist; // outside the head: distance to it in units. 0 on and inside it. 1 when far
  float bodyDist; // distance to the body's outline in units: below 0 inside, above 0 outside
  float eye;      // 1 on the solid core of an eye
  vec3 share;     // a point on the head as shares of its half sizes, -1 to 1 each way. Turns and spins with the head
  vec2 bodyAt;    // a point on the body for its colours, in units. Moves with the body
  float size;     // the head's radius on screen, in units
  float time;     // seconds
};

const vec3 LOOK_LIGHT = vec3(-0.45, 0.65, 0.62);

float lookLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float lookHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
vec2 lookHash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float lookNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(lookHash(i), lookHash(i + vec2(1.0, 0.0)), u.x), mix(lookHash(i + vec2(0.0, 1.0)), lookHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float lookFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * lookNoise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}
// The nearest and second nearest cell centre of a jittered grid: x nearest distance, y distance to the edge between cells, zw the nearest cell's id.
vec4 lookVoronoi(vec2 p) {
  vec2 g = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(float(x), float(y));
      vec2 c = o + lookHash2(g + o);
      float d = length(c - f);
      if (d < d1) { d2 = d1; d1 = d; id = g + o; }
      else if (d < d2) { d2 = d; }
    }
  }
  return vec4(d1, 0.5 * (d2 - d1), id);
}
// Lambert light from the upper left, 0 to 1.
float lookLight(vec3 n) { return clamp(dot(normalize(n), normalize(LOOK_LIGHT)), 0.0, 1.0); }
// A value snapped to 'steps' bands.
float lookBands(float v, float steps) { return floor(clamp(v, 0.0, 0.999) * steps) / max(steps - 1.0, 1.0); }
vec3 lookPosterize(vec3 c, float steps) { return floor(clamp(c, 0.0, 0.999) * steps) / max(steps - 1.0, 1.0); }
// A round dot screen: 1 inside a dot sized by 'value' (0 none, 1 full), on a grid 'size' pixels apart turned by 'angle' radians.
float lookDots(vec2 frag, float size, float angle, float value) {
  mat2 r = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  vec2 q = r * frag / size;
  vec2 cell = fract(q) - 0.5;
  float radius = sqrt(clamp(value, 0.0, 1.0)) * 0.62;
  return 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(cell));
}
// Parallel lines 'size' pixels apart at 'angle': 1 on a line whose thickness grows with 'value'.
float lookHatch(vec2 frag, float size, float angle, float value) {
  float d = abs(fract(dot(frag, vec2(cos(angle), sin(angle))) / size) - 0.5) * 2.0;
  return 1.0 - smoothstep(value - 0.15, value + 0.15, d);
}
// How close the pixel is to the figure's outline, in pixels. 0 on the line. Inside the head it uses the silhouette's slope.
float lookEdgePx(Look L) {
  float body = abs(L.bodyDist) / L.px;
  // On a round surface the distance in from the silhouette grows with the square of how much it faces the viewer.
  float head = L.head > 0.5 ? 0.5 * L.size * L.facing * L.facing / L.px : L.headDist / L.px;
  // The head lies over the body: inside the head only its edge counts.
  return L.head > 0.5 ? head : min(head, body);
}
// An ink line of 'width' pixels round the outline and the head's silhouette, 0 to 1.
float lookOutline(Look L, float width) {
  return 1.0 - smoothstep(width * 0.5, width * 0.5 + 1.0, lookEdgePx(L));
}
vec3 lookRgb(float h, float s, float v) {
  vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  return v * mix(vec3(1.0), k, s);
}
vec3 lookHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
// The person's picked colours, or the look's own.
vec3 lookInk(vec3 own) { return uLookOwn.x > 0.5 ? uLookInk : own; }
vec3 lookPaper(vec3 own) { return uLookOwn.y > 0.5 ? uLookPaper : own; }
// A look's answer: a colour and its alpha, not premultiplied.
`;

/** The switch. The tiers' own code comes first. */
export const LOOK_SWITCH = /* glsl */ `
${EASY_GLSL}
${OUTLINE_GLSL}
${PAINT_GLSL}

// Some looks read the figure at a coarser grid of pixels. This moves the pixel before the figure is drawn.
vec2 lookCoord(vec2 frag) {
  // At no strength the figure is read where it is; between, part of the way.
  float amount = clamp(uLookAmount, 0.0, 1.0);
  if (uLook < 0.5 || amount <= 0.0) return frag;
  vec2 moved = uLook < 19.5 ? coordEasy(uLook, frag) : (uLook < 29.5 ? coordOutline(uLook, frag) : coordPaint(uLook, frag));
  return mix(frag, moved, amount);
}

vec4 lookPaint(Look L) {
  vec4 none = vec4(L.colour, L.alpha);
  if (uLook < 0.5) return none;
  vec4 out_;
  if (uLook < 19.5) out_ = lookEasy(uLook, L);
  else if (uLook < 29.5) out_ = lookOutlined(uLook, L);
  else out_ = lookPainted(uLook, L);
  return mix(none, out_, clamp(uLookAmount, 0.0, 1.0));
}
`;
