// The hands: two flat, puffy hands of the body's own colours, drawn over the figure. Each is a palm, four fingers and
// a thumb, joined softly. They are drawn as the body is, flat, with light from their own outline.
export const HANDS_GLSL = /* glsl */ `
uniform vec4 uHandR;    // the figure's right hand (on the viewer's left): centre in units, turn in radians, size
uniform vec4 uHandL;    // the figure's left hand (on the viewer's right)
uniform vec4 uFingerR;  // how far each finger curls, 0 straight to 1 a fist: index, middle, ring, little
uniform vec4 uFingerL;
uniform vec4 uThumbR;   // the thumb's curl, its angle out from the palm in radians, how far the fingers fan, 0 hidden to 1 shown
uniform vec4 uThumbL;

float handCapsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - r;
}
float handBox(vec2 p, vec2 half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float handSmin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// One hand in its own frame, fingers up and the thumb towards -x, in units at size 1.
// Returns the distance to its outline in x, and how near two parts meet (for the creases between fingers) in y.
vec2 handShape(vec2 q, vec4 curl, vec4 thumb) {
  float palm = handBox(q, vec2(0.029, 0.032), 0.017);
  float d = palm;
  float d1 = palm;
  float d2 = 1.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float c = i == 0 ? curl.x : (i == 1 ? curl.y : (i == 2 ? curl.z : curl.w));
    float len = (i == 0 ? 0.04 : (i == 1 ? 0.045 : (i == 2 ? 0.042 : 0.034))) * (1.0 - 0.72 * c);
    float r = i == 3 ? 0.0066 : 0.0076;
    float a = (fi - 1.5) * 0.2 * thumb.z;
    vec2 base = vec2(-0.0215 + fi * 0.0143, 0.024);
    vec2 tip = base + len * vec2(sin(a), cos(a));
    float f = handCapsule(q, base, tip, r);
    if (f < d1) { d2 = d1; d1 = f; } else if (f < d2) { d2 = f; }
    d = handSmin(d, f, 0.005);
  }
  float ta = thumb.y;
  vec2 tbase = vec2(-0.024, -0.008);
  vec2 tdir = vec2(-sin(ta), cos(ta));
  float th = handCapsule(q, tbase, tbase + tdir * 0.032 * (1.0 - 0.55 * thumb.x), 0.0085);
  if (th < d1) { d2 = d1; d1 = th; } else if (th < d2) { d2 = th; }
  d = handSmin(d, th, 0.006);
  return vec2(d, d2 - d1);
}

// One hand placed on the screen. 'mirror' is 1 for the left hand (thumb towards the middle on the right), -1 for the right.
vec2 handAt(vec2 p, vec4 at, vec4 curl, vec4 thumb, float mirror) {
  vec2 o = (p - at.xy) / max(at.w, 1e-3);
  o.x *= mirror;
  float c = cos(at.z);
  float s = sin(at.z);
  vec2 q = vec2(c * o.x - s * o.y, s * o.x + c * o.y);
  vec2 h = handShape(q, curl, thumb);
  return vec2(h.x * at.w, h.y * at.w);
}

// One hand's colour and cover at p. rgb is premultiplied. Writes its distance to the outline into 'dist'.
vec4 handLayer(vec2 p, vec4 at, vec4 curl, vec4 thumb, float mirror, float px, out float dist, out vec3 normal) {
  dist = 1.0;
  normal = vec3(0.0, 0.0, 1.0);
  float show = thumb.w;
  if (show <= 0.001 || length(p - at.xy) > 0.11 * at.w) return vec4(0.0);
  vec2 h = handAt(p, at, curl, thumb, mirror);
  float d = h.x;
  dist = d;
  float edge = max(1.2 * px, 0.0015);
  float alpha = (1.0 - smoothstep(-edge, edge * 0.25, d)) * show;
  if (alpha <= 0.0) return vec4(0.0);
  // Puffy: near its outline the surface turns away, so the light falls off there.
  const float e = 0.0015;
  vec2 grad = vec2(handAt(p + vec2(e, 0.0), at, curl, thumb, mirror).x - handAt(p - vec2(e, 0.0), at, curl, thumb, mirror).x,
                   handAt(p + vec2(0.0, e), at, curl, thumb, mirror).x - handAt(p - vec2(0.0, e), at, curl, thumb, mirror).x) / (2.0 * e);
  float rise = 1.0 - clamp(-d / (0.012 * at.w), 0.0, 1.0);
  normal = normalize(vec3(grad * rise * 1.3, 1.0));
  // The body's own colours, read where the hand would sit on the chest.
  vec2 q = (p - at.xy) / max(at.w, 1e-3);
  vec3 col = bodyColour(vec2(q.x * 0.8, uBody.x - 0.24 + q.y * 0.8));
  float lit = clamp(dot(normal, normalize(vec3(-0.4, 0.6, 0.7))), 0.0, 1.0);
  col *= 0.78 + 0.32 * lit;
  // A pale rim like the head's, and a soft crease between fingers.
  col = mix(col, vec3(1.0), 0.28 * (1.0 - normal.z));
  float crease = (1.0 - smoothstep(0.0, 0.0022 * at.w, h.y)) * smoothstep(0.0, -0.004 * at.w, d);
  col *= 1.0 - 0.18 * crease;
  return vec4(col * alpha, alpha);
}
`;
