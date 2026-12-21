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
uniform float uHandShape; // 0 classic, 1 cartoon, 2 mitten, 3 paw, 4 orb, 5 slender, 6 chunky, 7 star
uniform vec2 uHandWidth;  // how wide each hand looks, right and left: 1 palm on, smaller side-on
uniform vec2 uHandBack;   // which side each hand shows, right and left: 0 the palm, 1 the back. Between, it is turning over
// Set by handAt for the hand being drawn: 1 while it shows its back.
float handBackNow = 0.0;
// Set by handAt too: how wide the hand being drawn looks (1 palm on, smaller side-on).
float handWidthNow = 1.0;
// Set by handShape: how much of the hand shows at this point, 1 everywhere but the end of the wrist, which fades out.
float handFadeNow = 1.0;

// The numbers of a hand shape: palm half-size and roundness, finger count, length, thickness and spacing, thumb length and thickness.
struct HandForm { vec2 palm; float round_; float fingers; float len; float thick; float space; float tip; float thumbLen; float thumbThick; };
HandForm handForm(float shape) {
  HandForm f;
  f.palm = vec2(0.029, 0.032); f.round_ = 0.017; f.fingers = 4.0; f.len = 1.0; f.thick = 1.0; f.space = 1.0; f.tip = 1.0; f.thumbLen = 1.0; f.thumbThick = 1.0;
  if (shape > 0.5 && shape < 1.5) {        // cartoon: three fat fingers and a big thumb, like a cartoon glove
    f.palm = vec2(0.033, 0.03); f.round_ = 0.026; f.fingers = 3.0; f.len = 0.82; f.thick = 1.8; f.space = 1.6; f.thumbLen = 1.0; f.thumbThick = 1.6;
  } else if (shape > 3.5 && shape < 4.5) { // orb: a round floating fist with no fingers
    f.palm = vec2(0.042, 0.042); f.round_ = 0.042; f.fingers = 0.0; f.thumbLen = 0.0;
  } else if (shape > 4.5 && shape < 5.5) { // slender: a narrow palm and long thin fingers that taper
    f.palm = vec2(0.025, 0.033); f.round_ = 0.014; f.len = 1.38; f.thick = 0.68; f.space = 0.88; f.tip = 0.55; f.thumbLen = 1.25; f.thumbThick = 0.7;
  } else if (shape > 5.5 && shape < 6.5) { // chunky: a square palm and short fat fingers
    f.palm = vec2(0.034, 0.03); f.round_ = 0.012; f.len = 0.7; f.thick = 1.4; f.space = 1.15; f.thumbLen = 0.8; f.thumbThick = 1.35;
  }
  return f;
}

// A five-pointed star with soft points, for the star hand.
float handStar(vec2 p, float r, float inner) {
  float a = atan(p.x, p.y);
  float seg = 6.28318 / 5.0;
  float k = mod(a + seg * 0.5, seg) - seg * 0.5;
  vec2 q = length(p) * vec2(sin(abs(k)), cos(k));
  vec2 tip = vec2(0.0, r);
  vec2 valley = inner * r * vec2(sin(seg * 0.5), cos(seg * 0.5));
  vec2 e = valley - tip;
  vec2 w = q - tip;
  float h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
  float d = length(w - e * h);
  float side = e.x * w.y - e.y * w.x;
  return (side > 0.0 ? d : -d) - 0.006;
}

vec2 handShape(vec2 q, vec4 curl, vec4 thumb) {
  float shape = uHandShape;
  // Star: one soft star; the curl draws its points in.
  if (shape > 6.5) {
    float c = 0.25 * (curl.x + curl.y + curl.z + curl.w);
    return vec2(handStar(q - vec2(0.0, 0.01), 0.05 * (1.0 - 0.3 * c), 0.5), 1.0);
  }
  // Paw: a round pad with four small toe pads in an arc above it, and a dew pad for a thumb.
  if (shape > 2.5 && shape < 3.5) {
    float d = length(q * vec2(1.0, 1.1)) - 0.03;
    float d1 = d;
    float d2 = 1.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float c = i == 0 ? curl.x : (i == 1 ? curl.y : (i == 2 ? curl.z : curl.w));
      float a = (fi - 1.5) * 0.42;
      vec2 at = vec2(sin(a), cos(a)) * (0.045 - 0.012 * c);
      float toe = length(q - at) - 0.012;
      if (toe < d1) { d2 = d1; d1 = toe; } else if (toe < d2) { d2 = toe; }
      d = handSmin(d, toe, 0.004);
    }
    float dew = length(q - vec2(-0.032, -0.012) - vec2(-sin(thumb.y), cos(thumb.y)) * 0.01 * (1.0 - thumb.x)) - 0.009;
    d = handSmin(d, dew, 0.004);
    return vec2(d, d2 - d1);
  }
  HandForm f = handForm(shape);
  // The palm is wider across the knuckles than at the wrist, with the soft mound at the thumb's root.
  float across = clamp((q.y + f.palm.y) / (2.0 * f.palm.y), 0.0, 1.0);
  float taper = mix(0.84, 1.04, across);
  float palm = handBox(vec2(q.x / taper, q.y), f.palm, f.round_) * taper;
  if (f.fingers > 0.5) palm = handSmin(palm, length(q - vec2(-f.palm.x * 0.5, -f.palm.y * 0.35)) - 0.016 * f.thumbThick, 0.008);
  // A short wrist below the palm that fades out, so the hand has somewhere to come from.
  if (f.fingers > 0.5 || shape > 1.5 && shape < 2.5) {
    float wrist = handCapsule(q, vec2(0.002, -f.palm.y + 0.006), vec2(0.004, -f.palm.y - 0.024), f.palm.x * 0.7);
    palm = handSmin(palm, wrist, 0.008);
    handFadeNow = smoothstep(-f.palm.y - 0.026, -f.palm.y - 0.006, q.y);
  }
  float d = palm;
  float d1 = palm;
  float d2 = 1.0;
  // The outline of each finger folded over the palm, so a fist shows where its fingers lie.
  float fold = 1.0;
  // Mitten: the four fingers are one piece; it curls as far as the fingers do on average.
  if (shape > 1.5 && shape < 2.5) {
    float c = 0.25 * (curl.x + curl.y + curl.z + curl.w);
    float top = 0.024 + 0.042 * (1.0 - 0.7 * c);
    float mitt = handBox(q - vec2(0.0, 0.5 * (top + 0.0)), vec2(0.03, 0.5 * top), 0.026);
    d = handSmin(d, mitt, 0.006);
    d1 = d;
  } else if (f.fingers > 0.5) {
    // Turned side-on, a curling finger is seen bending: its tip swings out towards the palm's side. Facing the viewer
    // it is seen end-on, shortening and folding down over the palm. 'swing' is how much of the bend shows sideways,
    // in this frame, where x is later squeezed by the hand's width.
    float w = clamp(handWidthNow, 0.2, 1.0);
    float swing = sqrt(max(0.0, 1.0 - w * w)) / w;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      if (fi > f.fingers - 0.5) break;
      // Never quite straight: a resting finger has a slight curve.
      float c = 0.06 + 0.94 * (i == 0 ? curl.x : (i == 1 ? curl.y : (i == 2 ? curl.z : curl.w)));
      float own = f.fingers < 3.5 ? 0.042 : (i == 0 ? 0.04 : (i == 1 ? 0.045 : (i == 2 ? 0.042 : 0.034)));
      float len = own * f.len;
      float r = (i == 3 ? 0.0066 : 0.0076) * f.thick;
      float mid = 0.5 * (f.fingers - 1.0);
      float a = (fi - mid) * (0.05 + 0.2 * thumb.z) * (1.0 - c);
      // The knuckles sit on a gentle arch, the middle ones highest.
      vec2 base = vec2((fi - mid) * 0.0143 * f.space, f.palm.y - 0.007 - 0.0025 * (fi - mid) * (fi - mid));
      vec2 up = vec2(sin(a), cos(a));
      vec2 out_ = vec2(-up.y, up.x) * swing;
      // Three bones, each bending a little more than the last: a fist at full curl, a hook side-on.
      float b1 = 1.05 * c;
      float b2 = b1 + 1.25 * c;
      float b3 = b2 + 0.85 * c;
      vec2 j1 = base + (up * cos(b1) + out_ * sin(b1)) * len * 0.46;
      vec2 j2 = j1 + (up * cos(b2) + out_ * sin(b2)) * len * 0.30;
      vec2 tip = j2 + (up * cos(b3) + out_ * sin(b3)) * len * 0.24;
      float fing = handCapsule(q, base, j1, r);
      fing = handSmin(fing, handCapsule(q, j1, j2, r * 0.93), 0.002);
      fing = handSmin(fing, handCapsule(q, j2, tip, r * mix(0.86, 0.95, c) * mix(1.0, f.tip, 1.0 - c)), 0.002);
      if (fing < d1) { d2 = d1; d1 = fing; } else if (fing < d2) { d2 = fing; }
      d = handSmin(d, fing, 0.005);
      // Facing the viewer, the outer bones of a curled finger lie over the palm; their outlines show where they are.
      // From the back they are hidden behind the knuckles.
      if (c > 0.55 && handBackNow < 0.5) fold = min(fold, abs(min(handCapsule(q, j1, j2, r * 0.93), handCapsule(q, j2, tip, r * 0.9))) + 0.004 * (1.0 - c));
    }
  }
  if (f.thumbLen > 0.01) {
    // The thumb has two bones from low on the palm's side. Curling, it swings in across the palm,
    // so in a fist it lies over the folded fingers.
    float ta = thumb.y;
    float bend = 1.45 * thumb.x;
    vec2 tbase = vec2(-f.palm.x + 0.006, -0.012);
    float a1 = ta - 0.35 * bend;
    float a2 = ta - bend;
    vec2 t1 = tbase + vec2(-sin(a1), cos(a1)) * 0.02 * f.thumbLen;
    vec2 t2 = t1 + vec2(-sin(a2), cos(a2)) * 0.017 * f.thumbLen;
    float th = handSmin(handCapsule(q, tbase, t1, 0.009 * f.thumbThick), handCapsule(q, t1, t2, 0.0078 * f.thumbThick), 0.002);
    if (th < d1) { d2 = d1; d1 = th; } else if (th < d2) { d2 = th; }
    d = handSmin(d, th, 0.006);
    if (thumb.x > 0.5 && handBackNow < 0.5) fold = min(fold, abs(handCapsule(q, t1, t2, 0.0078 * f.thumbThick)) + 0.003 * (1.0 - thumb.x));
  }
  return vec2(d, min(d2 - d1, fold));
}

// One hand placed on the screen. 'mirror' is 1 for the left hand, -1 for the right. Showing its palm with the fingers
// up, a hand's thumb is towards the figure's middle; showing its back, the thumb is towards the outside.
vec2 handAt(vec2 p, vec4 at, vec4 curl, vec4 thumb, float mirror) {
  vec2 o = (p - at.xy) / max(at.w, 1e-3);
  o.x *= mirror;
  float c = cos(at.z);
  float s = sin(at.z);
  vec2 q = vec2(c * o.x - s * o.y, s * o.x + c * o.y);
  // Showing its back, the hand is the mirror image across its fingers: the thumb is on the other side.
  // Turning over, it goes edge-on half way.
  float back = clamp(mirror > 0.0 ? uHandBack.y : uHandBack.x, 0.0, 1.0);
  handBackNow = step(0.5, back);
  if (back > 0.5) q.x = -q.x;
  // Turned side-on, the hand narrows across its palm.
  float width = clamp((mirror > 0.0 ? uHandWidth.y : uHandWidth.x) * max(0.3, abs(1.0 - 2.0 * back)), 0.2, 1.5);
  q.x /= width;
  handWidthNow = width;
  handFadeNow = 1.0;
  vec2 h = handShape(q, curl, thumb);
  return vec2(h.x * at.w * min(width, 1.0), h.y * at.w);
}

// One hand's colour and cover at p. rgb is premultiplied. Writes its distance to the outline into 'dist'.
vec4 handLayer(vec2 p, vec4 at, vec4 curl, vec4 thumb, float mirror, float px, out float dist, out vec3 normal) {
  dist = 1.0;
  normal = vec3(0.0, 0.0, 1.0);
  float show = thumb.w;
  if (show <= 0.001 || length(p - at.xy) > 0.11 * at.w) return vec4(0.0);
  vec2 h = handAt(p, at, curl, thumb, mirror);
  float fade = handFadeNow;
  float d = h.x;
  dist = d;
  float edge = max(1.2 * px, 0.0015);
  float alpha = (1.0 - smoothstep(-edge, edge * 0.25, d)) * show * fade;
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
  // A soft darker edge, so a hand in front of the body reads as its own shape.
  col *= 0.72 + 0.28 * smoothstep(0.0, 0.0035 * at.w, -d);
  return vec4(col * alpha, alpha);
}
`;
