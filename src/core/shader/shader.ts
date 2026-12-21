// The figure: a solid head found by stepping along each pixel's ray, over a
// flat neck and shoulders. Both take their outline from a small texture of
// widths, and every size that belongs to one figure comes in as a uniform, so
// the figure can change without the shader being built again.
// Colour comes from colour-glsl.ts.
import { COLOUR } from "./colour-glsl.ts";
import { BALL_GLSL } from "./ball-glsl.ts";
import { SLICE } from "../parts/figure.ts";
import { SAMPLES } from "../parts/heads.ts";
import { BLOBS } from "../sprouts.ts";
import { LOOK_HEAD, LOOK_SWITCH, LOOK_TOOLS } from "./looks/core-glsl.ts";
import { HANDS_GLSL } from "./hands-glsl.ts";

const f = (value: number) => value.toFixed(5);

export const VERTEX = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENT = /* glsl */ `
#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
${LOOK_HEAD}
const int BLOBS = ${BLOBS};

uniform vec2 uRes;
uniform sampler2D uOutline;  // row 0: the head's half-widths squared, chin to crown. Row 1: the same head with its fullest jaw. Row 2: body half-widths, base to top
uniform vec2 uRange;     // what a stored 1 stands for: in the head's rows, in the body's row
uniform vec4 uHead;      // the head: widest half-width, half height, height of the point it turns about, depth as a share of width
uniform float uDrift;    // how far the head's slices drift back from jaw to crown, in units
uniform vec4 uEye;       // the right eye: its centre on the head, its half-width and half height. The left eye mirrors it
uniform float uPill;     // 0 oval eyes, 1 pills with round ends
uniform vec4 uBody;      // the body: heights of the top and base of its widths, half-width of the neck, widest half-width
uniform vec2 uBallEye;   // the eyes on the ball: how much smaller they are, and their height before that shrinking
uniform vec2 uShow;      // how strongly the fine spikes pale what they stand on: on the figure, on the ball
uniform float uUnit;     // pixels in one figure unit
uniform float uLift;     // head centre above the window centre, in units
uniform float uFace;     // 0 for the bust, 1 for the face alone
uniform vec3 uTurn;      // yaw, pitch, roll in radians
uniform vec2 uOpen;      // left and right eye, 0 dash to 1 open
uniform float uEyeSize;  // eye size as a share of the head's own
uniform vec4 uEyeForm;   // width and height as shares of the head's own eye, radians the outer corner is raised by, how much larger the right eye is
uniform vec4 uLids;      // upper lid: height and its rise towards the outer corner. Lower lid: depth and rise
uniform float uSag;      // how far the shoulders drop, in units
uniform float uFur;      // how tall the fine spikes on the head and body stand, in units
uniform vec4 uBlob[BLOBS];    // what grows out of the head: each one's root and tip, in units from the head's place on screen
uniform vec2 uBlobFat[BLOBS]; // each one's half-width at its root and at its tip
uniform vec2 uBlobs;          // 1 while any of them is out, and how softly neighbours run together, in units
uniform float uGlow;
uniform float uSoft;
uniform float uBreath;   // -1 to 1
uniform vec2 uGaze;      // how far the eyes have slid across the face, in units
uniform float uSway;     // sideways shift of the shoulders, in units
uniform float uZoom;     // 1 at rest, larger when it leans in
uniform vec2 uWide;      // how much wider than at rest: head, shoulders
uniform float uTall;     // how much taller than at rest the head is
uniform float uChin;     // 0 the head's own jaw, 1 its fullest
uniform vec2 uReach;     // how far the head pushes out towards what it looks at, in units

// Set once a pixel in main(): how full the jaw is. It is uChin at rest and fullest as the head becomes the ball.
float gChin;
// What the looks read about a pixel, set as the figure is drawn.
float gBodyDist;
vec2 gBodyAt;
float gHeadDist;
vec3 gNormal;
float gFacing;
float gHeadCover;
float gEyeCore;
vec3 gHeadShare;

uniform float uClock;    // seconds

${COLOUR}
${BALL_GLSL}
${HANDS_GLSL}

mat3 turnMatrix(vec3 turn) {
  float cy = cos(turn.x), sy = -sin(turn.x);
  float cp = cos(turn.y), sp = -sin(turn.y);
  float cr = cos(turn.z), sr = sin(turn.z);
  mat3 yaw = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, cp, -sp, 0.0, sp, cp);
  mat3 roll = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  return roll * yaw * pitch;
}

// A 16-bit value read from two channels of one row, as a share of that row's
// range. Reading between samples still gives the right value, because the
// decoding is a plain weighted sum. v picks the row.
float tableAt(float along, float v) {
  float u = mix(0.5, ${SAMPLES - 1}.5, clamp(along, 0.0, 1.0)) / ${SAMPLES}.0;
  vec4 texel = texture2D(uOutline, vec2(u, v));
  return (texel.r * 65280.0 + texel.g * 255.0) / 65535.0;
}

// The head's rows hold widths squared. Near the crown and the chin the width
// goes as a square root, so its square runs straight between samples and the
// ends come out round instead of pointed. Rows 0 and 1 are the head's own jaw
// and its fullest. A feeling fills the jaw out by reading between the two
// rows, which blends them.
float headWidth(float y) {
  return sqrt(tableAt((y + uHead.y) / (2.0 * uHead.y), (0.5 + gChin) / 3.0) * uRange.x);
}

// The shoulders widen from the neck out, so the neck keeps its own width.
// Above the top of its widths the body carries on at the width of its neck.
float bodyWidth(float y) {
  float own = tableAt((y - uBody.y) / (uBody.x - uBody.y), 5.0 / 6.0) * uRange.y;
  return uBody.z + (own - uBody.z) * uWide.y;
}

// How deep each level slice is for its width, and where its middle sits front
// to back. The slices are a little deeper towards the crown.
vec2 depthAt(float y) {
  float share = y / uHead.y;
  return vec2(
    uHead.w * mix(${f(SLICE.deep[0])}, ${f(SLICE.deep[1])}, smoothstep(${f(SLICE.deepFrom)}, ${f(SLICE.deepTo)}, share)),
    uDrift * mix(1.0, -1.0, smoothstep(${f(SLICE.driftFrom)}, ${f(SLICE.driftTo)}, share)));
}

// How fast the width squared changes with height. The width itself turns
// straight down at the crown and the chin, where its slope has no limit. Its
// square stays smooth there, so the distance and the facing are built on it.
float headSquareSlope(float y) {
  float reach = 0.032 * uHead.y;
  float low = max(y - reach, -uHead.y);
  float high = min(y + reach, uHead.y);
  float a = headWidth(low);
  float b = headWidth(high);
  return (b * b - a * a) / (high - low);
}

// A taller head is the resting head stretched up and down from the point it
// turns about, so it stays seated on the neck. This maps a point on the
// stretched head back to the resting one.
vec3 unstretch(vec3 p) {
  return vec3(p.x, uHead.z + (p.y - uHead.z) / uTall, p.z);
}

// The head seen from the front is exactly its outline. Each level slice is an
// oval of the outline's width.
float headDistance(vec3 p) {
  p = unstretch(p);
  float y = clamp(p.y, -uHead.y, uHead.y);
  float w = headWidth(y);
  float lean = headSquareSlope(y);
  vec2 depth = depthAt(y);
  // Widening stretches each slice sideways only. Its depth stays as it was.
  float r = length(vec2(p.x / uWide.x, (p.z - depth.y) / depth.x));
  float d = (r * r - w * w) / max(sqrt(4.0 * r * r + lean * lean), 1e-4) * min(min(depth.x, uWide.x), min(uTall, 1.0));
  float past = abs(p.y) - uHead.y;
  return past > 0.0 ? length(vec2(max(d, 0.0), past)) : d;
}

// Which way the surface faces, worked out from the slice's oval and the slope
// of the width. Differencing headDistance would difference that slope a second
// time and every bump in a drawn outline would show in the shading.
vec3 headNormal(vec3 p) {
  p = unstretch(p);
  float y = clamp(p.y, -uHead.y, uHead.y);
  vec2 depth = depthAt(y);
  vec2 q = vec2(p.x / uWide.x, (p.z - depth.y) / depth.x);
  float reach = 0.054 * uHead.y;
  vec2 above = depthAt(y + reach);
  vec2 below = depthAt(y - reach);
  float drift = ((p.z - above.y) / above.x - (p.z - below.y) / below.x) / (2.0 * reach);
  return normalize(vec3(2.0 * q.x / uWide.x, (2.0 * q.y * drift - headSquareSlope(y)) / uTall, 2.0 * q.y / depth.x));
}

// Set once a pixel in main(): a bulge that travels up through the head as the
// body arrives in it, and the height it has reached.
float gSwell;
float gSwellAt;

// What grows out of the head. Each is a tapered stroke from a root inside the
// head to a tip, drawn flat behind the head and measured once a pixel.
// sprouts.ts moves them. Returns the distance to the nearest in units, and how
// far along it the pixel is from root to tip.
vec2 sproutDistance(vec2 q, vec2 centre, vec2 frame) {
  float d = 1.0;
  float along = 0.0;
  float k = uBlobs.y;
  for (int i = 0; i < BLOBS; i++) {
    vec2 pa = q - uBlob[i].xy;
    vec2 ba = uBlob[i].zw - uBlob[i].xy;
    // When a spring overshoots, ease the tip into the last tenth of the portrait.
    if (uFace > 0.5) {
      vec2 tip = uBlob[i].zw + centre;
      vec2 past = max(abs(tip) + uBlobFat[i].y - 0.9 * frame, vec2(0.0));
      ba -= sign(tip) * past * past / (past + 0.05 * frame);
    }
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-7), 0.0, 1.0);
    float one = length(pa - ba * h) - mix(uBlobFat[i].x, uBlobFat[i].y, h);
    // Neighbours run together like drops.
    float w = clamp(0.5 + 0.5 * (d - one) / k, 0.0, 1.0);
    along = mix(along, h, w);
    d = mix(d, one, w) - k * w * (1.0 - w);
  }
  return vec2(d, along);
}

// The head on its way to becoming the ball. Each is measured in its own frame and the two are blended.
float figureDistance(vec3 local) {
  float d = gShape <= 0.0 ? headDistance(local)
    : gShape >= 1.0 ? ballDistance(gSpin * local)
    : mix(headDistance(local), ballDistance(gSpin * local), gShape);
  if (gSwell <= 0.0) return d;
  float off = (local.y - gSwellAt) / (0.48 * uHead.y);
  return d - gSwell * exp(-off * off);
}

float roundBox(vec2 p, vec2 half_, float radius) {
  vec2 q = abs(p) - half_ + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

// The neck and shoulders, from the body's widths. The neck carries on up
// behind the head, so no gap opens under the jaw.
// The neck ends in a round cap centred at the height given, the point the head
// turns about. That point is deep inside the head, further from its surface
// than the cap is wide, so the head covers the neck's end at every turn.
float bodyDistance(vec2 p, float top) {
  float past = p.y - top;
  if (past > 0.0) return length(vec2(p.x, past)) - bodyWidth(top);
  float w = bodyWidth(p.y);
  float slope = (bodyWidth(p.y + 0.004) - bodyWidth(p.y - 0.004)) / 0.008;
  return (abs(p.x) - w) / sqrt(1.0 + slope * slope);
}

// Where a point of the figure is for the waves: the whole figure bent round as
// if it were part of a ball, so one wave runs through the body and the head.
vec3 waveAt(vec2 fig) {
  return normalize(vec3(fig.x * 1.7, (fig.y - uBody.x + 0.05) * 2.3, 0.5));
}

// One eye. Returns the solid core in x and the glow round it in y.
// side is -1 for the left eye and 1 for the right. An open eye is the head's
// own eye, an oval or a pill, turned about its middle and cut flat by
// a lid above and a lid below when the feeling brings them in. A shut one is a
// level dash.
vec2 eye(vec2 at, float side, float open, float aa) {
  // With an uneven pair the right eye grows and the left shrinks a little.
  vec2 own = uEye.zw * uEyeSize * (1.0 + uEyeForm.w * (side > 0.0 ? 1.0 : -0.4));
  // One length for the eye's size whatever its shape.
  float mean = sqrt(own.x * own.y);
  float lean = -side * uEyeForm.z * open;
  float c = cos(lean), s = sin(lean);
  at = mat2(c, s, -s, c) * at;
  vec2 half_ = vec2(mix(max(own.x, 1.2 * mean), own.x * uEyeForm.x, open), mix(0.16 * mean, own.y * uEyeForm.y, open));
  float box = roundBox(at, half_, min(half_.x, half_.y));
  float oval = (length(at / half_) - 1.0) * min(half_.x, half_.y);
  float awake = smoothstep(0.2, 0.8, open);
  float d = mix(box, mix(oval, box, uPill), awake);
  // The lids, measured on the eye's own size. out_ runs from -1 at the inner corner to 1 at the outer.
  float out_ = side * at.x / own.x;
  float rise = own.y / 1.22;
  float upper = at.y - rise * (mix(2.0, uLids.x, awake) + uLids.y * out_);
  float lower = rise * (uLids.w * out_ - mix(2.0, uLids.z, awake)) - at.y;
  float blend = 0.25 * min(own.x, rise);
  d = smax(smax(d, upper, blend), lower, blend);
  return vec2(1.0 - smoothstep(-aa, aa, d), exp(-max(d, 0.0) / (0.6 * mean)));
}

// The mouth, below the eyes and drawn as they are, in light.
uniform vec4 uMouth;      // how open (0 shut to 1 wide), its curve (-1 a frown to 1 a smile), its half-width in units, 0 hidden to 1 shown
uniform vec4 uMouthForm;  // how round it is (1 an "o"), the smile lines at its corners (0 to 1), how far below the eyes, how pressed (cross)

float mouthSegment(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

// Returns the solid core in x and the glow round it in y. 'at' is from the mouth's middle, in units.
// The mouth is a curved line; it opens along that curve, more in the middle than at the corners.
// A smile opens like a D (the lower lip drops); a frown opens the other way. Round, it becomes an "o".
// Smiling, a short line at each corner shows where the cheek lifts.
vec2 mouth(vec2 at, float aa) {
  float w = max(uMouth.z, 1e-3);
  float open = clamp(uMouth.x, 0.0, 1.0) * (1.0 - 0.6 * uMouthForm.w);
  float curve = clamp(uMouth.y, -1.0, 1.0);
  float round_ = clamp(uMouthForm.x, 0.0, 1.0);
  // Round, the mouth narrows.
  float wide = w * mix(1.0, 0.55, round_);
  float u = clamp(at.x / wide, -1.0, 1.0);
  float bow = 1.0 - u * u;
  // The middle line: the corners lift for a smile and drop for a frown.
  float lift = curve * 0.38 * wide;
  float mid = lift * (u * u - 0.35);
  float thick = 0.13 * w;
  float tall = open * w * mix(1.15, 1.0, round_);
  // A smile keeps the top lip near the line and drops the lower; a frown the other way; round opens both.
  float smileOpen = max(curve, 0.0) * (1.0 - round_);
  float frownOpen = max(-curve, 0.0) * (1.0 - round_);
  float top = mid + tall * pow(bow, 0.6) * mix(0.5, 0.12, smileOpen) * mix(1.0, 1.6, frownOpen);
  float low = mid - tall * pow(bow, 0.6) * mix(0.5, 1.0, smileOpen) * mix(1.0, 0.25, frownOpen);
  float over = abs(at.x) - wide;
  float inside = max(at.y - top, low - at.y);
  float d = length(max(vec2(over, inside), 0.0)) + min(max(over, inside), 0.0) - thick;
  // Round: an "o" of the same height.
  float oh = max(tall * 0.9 + thick, thick * 1.6);
  float ring = (length(at / vec2(wide * 0.75 + thick, oh)) - 1.0) * min(wide, oh);
  d = mix(d, ring, round_);
  // The smile lines: short strokes just past each corner, leaning in like a lifted cheek.
  float lines = clamp(uMouthForm.y, 0.0, 1.0) * (1.0 - round_);
  float cheek = 1.0;
  if (lines > 0.01) {
    float s = sign(at.x + 1e-5);
    // It grows out of the mouth's own corner and curls up past it, one piece with the mouth, thinning to its tip.
    vec2 corner = vec2(s * wide, lift * 0.65);
    vec2 a = corner;
    vec2 b = corner + vec2(s * 0.1 * w, 0.3 * w) * lines;
    float along = clamp(dot(at - a, b - a) / max(dot(b - a, b - a), 1e-8), 0.0, 1.0);
    cheek = mouthSegment(at, a, b, thick * mix(1.0, 0.7, along));
    // Blended into the mouth, so there is no gap and no seam where they meet.
    float k = 0.06 * w;
    float h = clamp(0.5 + 0.5 * (cheek - d) / k, 0.0, 1.0);
    d = mix(cheek, d, h) - k * h * (1.0 - h);
  }
  float core = 1.0 - smoothstep(-aa, aa, d);
  return vec2(core, exp(-max(d, 0.0) / (0.35 * w)));
}

vec4 bodyLayer(vec2 p, vec3 headAt, vec3 pivot, float soft, float needles, float px) {
  if (uFace > 0.5) return vec4(0.0);
  float top = uBody.x;
  float rise = smoothstep(0.0, 0.62, uBall);
  // The flat body. The neck bends from the shoulders to the point the head
  // turns about, which moves as the head pushes out towards what it looks at.
  vec2 bp = p;
  bp.x -= uSway * smoothstep(top - 0.58, top - 0.13, p.y);
  vec2 nape = pivot.xy + headAt.xy;
  float bend = top - 0.19;
  float up = clamp((p.y - bend) / (nape.y - bend), 0.0, 1.0);
  bp.x -= (nape.x - uSway) * up * up * (3.0 - 2.0 * up);
  bp.y -= uBreath * 0.004 * smoothstep(top - 0.03, top - 0.33, p.y);
  // The shoulders drop or hunch, from just inside the neck's width out to the body's widest. The neck stays where it is.
  bp.y += uSag * smoothstep(0.7 * uBody.z, max(0.85 * uBody.w, uBody.z + 0.05), abs(bp.x));
  // The body's top stays below the point the head turns about. A head that sinks further pushes the body down with it, so the neck's cap never takes a shoulder's width.
  bp.y += max(top - nape.y, 0.0);
  float capY = max(nape.y, top);
  float bd = bodyDistance(bp, capY);
  // Where the body's colour is read. It runs upwards as the body does.
  vec2 cp = bp;
  // How far the rim that gathers the body starts from the head: past the bottom of the bust.
  float reach0 = 0.57 - top;
  if (rise > 0.0) {
    // What is left of the body lies inside a rim that closes in on the head
    // from below, so the base lifts first. The rim wobbles as it comes.
    vec2 off = p - headAt.xy;
    float away = length(off);
    float round_ = atan(off.x, -off.y);
    float reach = mix(reach0, 0.0, rise);
    float rim = reach * (1.0 + smoothstep(0.0, 0.2, rise) * (0.07 * sin(3.0 * round_ + 9.0 * uBall) + 0.04 * sin(5.0 * round_ - 14.0 * uBall + 1.0)));
    // The shoulders draw in towards the neck as the body runs up it.
    float slim = mix(1.0, 0.5, smoothstep(0.15, 0.9, rise));
    cp = vec2(bp.x / slim, bp.y - 0.3 * rise);
    bd = bodyDistance(vec2(bp.x / slim, bp.y), capY) * slim;
    // Joined softly, so there is no corner where the rim meets the sides.
    bd = smax(bd, away - rim, 0.07);
    // A bead hangs where the rim is lowest and rides up with it.
    float fat = 0.08 * sin(3.1416 * smoothstep(0.1, 1.0, rise));
    if (fat > 0.0) bd = smin(bd, length(off - vec2(0.04 * sin(7.0 * uBall), fat - reach)) - fat, 0.06);
  }
  // The soft edge lies inside the outline, so the figure fades out by the line.
  float bodyAlpha = 1.0 - smoothstep(-soft, soft * 0.25, bd);
  // The bust fades out at the bottom. The fade goes as the rim comes up through it, and the rim is its bottom edge from then on.
  float fade = smoothstep(top - 0.45, top - 0.23, p.y);
  bodyAlpha *= mix(fade, 1.0, 1.0 - smoothstep(reach0 - 0.32, reach0 - 0.08, mix(reach0, 0.0, rise))) * (1.0 - smoothstep(0.85, 1.0, rise));
  // The body's colours are pushed along the way the feeling flows and round its middle.
  {
    vec2 middle = vec2(0.0, top - 0.23);
    float twist = uFlow.z * 0.5 * sin(uFlowed.z * 1.7 - 5.0 * length(cp - middle));
    cp += 0.07 * vec2(
      uFlow.x * sin(7.0 * cp.x - 3.0 * uFlowed.x + 3.0 * cp.y) - twist * (cp.y - middle.y),
      uFlow.y * sin(7.0 * cp.y - 3.0 * uFlowed.y + 3.0 * cp.x) + twist * cp.x);
  }
  vec3 bodyColor = bodyColour(cp);
  // The ball's fine spikes, on the body too. The body is flat, so they are
  // drawn flat: a lattice of pale dots across it, and spikes along its outline
  // that stand out square to it. The same waves lift them.
  float fur = uFur * (1.0 - smoothstep(0.0, 0.25, rise));
  if (fur > 0.0 && bd < fur + 2.0 * px) {
    float pitch = uSpike.x * uBallR;
    vec3 round_ = waveAt(p);
    if (needles > 0.0 && bd > -min(soft, 0.0025)) {
      const float e = 0.003;
      vec2 out_ = normalize(vec2(
        bodyDistance(bp + vec2(e, 0.0), capY) - bodyDistance(bp - vec2(e, 0.0), capY),
        bodyDistance(bp + vec2(0.0, e), capY) - bodyDistance(bp - vec2(0.0, e), capY)) + 1e-6);
      float along = dot(bp, vec2(-out_.y, out_.x)) / pitch;
      float nearest_ = floor(along + 0.5);
      float tall = fur * furLift(round_, hash2(vec2(nearest_, floor(bp.y * 9.0) + 40.0)));
      float gap = spikeGap(abs(along - nearest_) * pitch, max(bd, 0.0), tall);
      // A spike only a pixel or two tall reads as a rough edge, so it is left out until it is tall enough to read as a point.
      float spike = needles * (1.0 - smoothstep(0.0, 1.2 * px, gap)) * fade * smoothstep(2.0 * px, 5.0 * px, tall);
      bodyColor = mix(bodyColor, vec3(1.0), 0.6 * spike * clamp(bd / max(fur, 1e-4), 0.0, 1.0));
      bodyAlpha = max(bodyAlpha, spike);
    }
    if (bd < 0.0) {
      vec2 q = bp / pitch;
      float row = floor(q.y / 0.866 + 0.5);
      q.x -= 0.5 * mod(row, 2.0);
      vec2 middle = vec2(floor(q.x + 0.5), row);
      float off = length(vec2(q.x - middle.x, q.y - row * 0.866)) / (0.5 * SPIKE_FILL);
      float lift = furLift(round_, hash2(middle + 23.0));
      bodyColor = mix(bodyColor, vec3(1.0), 0.6 * uShow.x * (fur / max(uFur, 1e-4)) * lift * max(1.0 - off, 0.0) * smoothstep(0.0, -2.0 * pitch, bd));
    }
  }
  gBodyDist = bd;
  gBodyAt = cp;
  return vec4(bodyColor * bodyAlpha, bodyAlpha);
}

${LOOK_TOOLS}
${LOOK_SWITCH}

void main() {
  gBodyDist = 1.0;
  gBodyAt = vec2(0.0);
  gHeadDist = 1.0;
  gNormal = vec3(0.0, 0.0, 1.0);
  gFacing = 1.0;
  gHeadCover = 0.0;
  gEyeCore = 0.0;
  gHeadShare = vec3(0.0);
  vec2 frag = lookCoord(gl_FragCoord.xy);
  vec2 p = (frag - 0.5 * uRes) / uUnit - vec2(0.0, uLift);
  // A close portrait leans in about its centre. The bust leans in about the neck.
  vec2 root = uFace > 0.5 ? vec2(0.0) : vec2(0.0, uBody.x - 0.13);
  float zoom = uFace > 0.5 ? mix(1.0, uZoom, 0.25) : uZoom;
  p = (p - root) / zoom + root;
  float px = 1.0 / (uUnit * zoom);
  // The fade grows faster than the setting, so its top end is a wide haze. At 0.5 it is 0.0025 units.
  float soft = 0.0025 * pow(2.0 * uSoft, 1.5);
  // The fine spikes along the outline are hard-edged. They thin away as the edge is made softer, or they would fill the fade in.
  float needles = 1.0 - smoothstep(0.0025, 0.012, soft);
  // How far past 0.5 the edge has been softened, 0 to 1.
  float hazy = smoothstep(0.0025, 0.037, soft);

  mat3 turn = turnMatrix(uTurn);
  // Gathering into the ball. The base of the body lifts first and the body
  // runs up into the head. The head swells as it arrives, then rounds off into
  // the ball where it is. The spikes come out last.
  // The jaw fills out once the body has gone in, so the blend into the ball has no point at the bottom.
  gChin = clamp(mix(uChin, 1.0, smoothstep(0.56, 0.76, uBall)), 0.0, 1.0);
  gShape = smoothstep(0.48, 0.9, uBall);
  gSpin = spinMatrix(uSpin);
  gGrow = smoothstep(0.9, 1.0, uBall);
  // Only the bust has a body to gather into the head.
  gSwell = uFace > 0.5 ? 0.0 : 0.23 * uHead.x * smoothstep(0.36, 0.56, uBall) * (1.0 - smoothstep(0.6, 0.88, uBall));
  gSwellAt = uHead.y * mix(-1.07, 0.75, smoothstep(0.36, 0.8, uBall));
  // The eyes shrink to fit the ball's face and sit near its middle.
  float eyeScale = mix(1.0, uBallEye.x, gShape);
  float eyeY = mix(uHead.z + (uEye.y - uHead.z) * uTall, uBallEye.y, gShape);
  vec2 eyeLeft = uGaze + vec2(-uEye.x * uWide.x, eyeY);
  vec2 eyeRight = uGaze + vec2(uEye.x * uWide.x, eyeY);
  gEyeLeft = eyeLeft * eyeScale;
  gEyeRight = eyeRight * eyeScale;
  gEyeClear = (1.1 * max(uEye.z * uEyeForm.x, uEye.w * uEyeForm.y) * uEyeSize + 0.012) * eyeScale;
  vec3 headAt = mix(vec3(uSway + uReach.x, uReach.y, 0.0), vec3(BALL_AT, 0.0), smoothstep(0.0, 0.9, uBall));
  // The ball bobs with its jiggle.
  headAt.y += 0.022 * uWobble * gShape;
  // A bouncing ball hops, and lands with a squash (the squash is the jiggle set from the render).
  if (uBallMove.x > 1.5 && uBallMove.x < 2.5) headAt.y += gShape * uBallR * 0.55 * abs(sin(uBallMove.y * 3.4));
  // The head turns about a point low in the skull. The ball turns about its own middle.
  vec3 pivot = vec3(0.0, uHead.z, 0.0) * (1.0 - gShape);

  // In a portrait the camera follows the middle of the turning head.
  if (uFace > 0.5) headAt.xy = (pivot * turn - pivot).xy;
  vec4 body = bodyLayer(p, headAt, pivot, soft, needles, px);
  vec3 paint = body.rgb;
  float bodyAlpha = body.a;
  float alpha = bodyAlpha;

  // The head.
  // Each step is at least STRIDE long, so a ray that skims the head still gets
  // past it within the loop and its closest pass is measured, which is what
  // draws the soft edge.
  const float START = 0.38;
  const float STRIDE = 0.008;
  // The solid head stops this far inside its outline and fades out by the line.
  float EDGE = min(soft * 0.6, 0.004);
  vec3 ro = vec3(p - headAt.xy, START);
  float t = 0.0;
  float nearest = 1.0;
  bool hit = false;
  vec3 local = vec3(0.0);
  vec3 closest = vec3(0.0);
  float headAlpha = 0.0;
  // How much of its own light a spike gives off at this pixel, 0 to 1.
  float lifted = 0.0;
  // How far the pixel is from what grows out of the head, and how far along it.
  vec2 sprout = vec2(1.0, 0.0);
  // The head's size on screen, as one length.
  float headR = sqrt(uHead.x * uHead.y);
  // Nothing of the head reaches a pixel this far from it, so the walk is skipped there.
  float headReach = 1.2 * length(vec2(uHead.x * max(uWide.x, 1.04 * uHead.w), uHead.y * max(uTall, 1.0))) + 0.4 * abs(uHead.z) + uFur + 0.04;
  bool nearHead = dot(ro.xy, ro.xy) < headReach * headReach;
  // What grows out of the head can reach further than the head's own walk is run for.
  if (uBlobs.x > 0.0 && dot(ro.xy, ro.xy) < (headReach + 0.3) * (headReach + 0.3)) {
    sprout = sproutDistance(ro.xy, headAt.xy + vec2(0.0, uLift / zoom), 0.5 * uRes * px);
  }
  if (gShape >= 1.0) {
    // The finished ball, spikes and all.
    vec3 foot;
    vec3 found = ballWalk(gSpin * (turn * ro), gSpin * (turn * vec3(0.0, 0.0, -1.0)), max(EDGE, 1.2 * px), foot);
    headAlpha = found.x;
    hit = found.x >= 1.0;
    // A ray that missed the ball altogether keeps its real distance to it, so looks that draw round the ball stay near it.
    // Measured against the ball's own shape the way the pixel lies, so a drop's tip or a cube's corner counts.
    vec3 missAt = gSpin * (turn * vec3(ro.xy, 0.0));
    float shapeR = uBallR * ballShapeAt(normalize(missAt + vec3(0.0, 0.0, 1e-5))) / max(ballStretch().y, 1e-3);
    gHeadDist = hit ? 0.0 : (found.x > 0.0 ? (1.0 - found.x) * 0.01 : clamp(length(ro.xy) - shapeR, 0.01, 1.0));
    // A risen spike glows along its whole length, most at its point.
    lifted = uShow.y * (0.3 * found.z + 0.7 * found.y);
    // Its colour is that of the ball under it, so a spike is made of the same stuff.
    local = foot * gSpin;
  } else if (nearHead) {
    for (int i = 0; i < 160; i++) {
      local = turn * (ro - vec3(0.0, 0.0, t) - pivot) + pivot;
      float d = figureDistance(local) + EDGE;
      if (d < nearest) { nearest = d; closest = local; }
      if (d < 0.0004) { hit = true; break; }
      t += max(d * 0.6, STRIDE);
      if (t > 2.0 * START) break;
    }
    // A long step can land inside the head. Walk back out to the surface.
    if (hit) {
      for (int i = 0; i < 3; i++) {
        t += figureDistance(local) + EDGE;
        local = turn * (ro - vec3(0.0, 0.0, t) - pivot) + pivot;
      }
    }
    // A ray that misses takes its colour from where it passed closest to the head.
    if (!hit) local = closest;
    headAlpha = hit ? 1.0 : 1.0 - smoothstep(0.0, EDGE, nearest);
    gHeadDist = hit ? 0.0 : max(nearest - EDGE, 0.0);
    // The fine spikes on the head. Seen end on they are pale dots. Past the
    // outline they stand out from the point the ray passed closest to.
    float fur = uFur * (1.0 - smoothstep(0.0, 0.25, uBall));
    if (fur > 0.0 && (hit || nearest < fur + EDGE + 2.0 * px)) {
      vec3 dir = normalize(unstretch(local) + 1e-5);
      vec4 near = spikeNear(dir);
      float across = length(dir - near.xyz) / (0.5 * SPIKE_FILL * uSpike.x);
      vec3 where = waveAt(p);
      float lift = furLift(where, near.w);
      // None over the eyes.
      lift *= hit ? smoothstep(1.0, 1.7, min(length(local.xy - eyeLeft), length(local.xy - eyeRight)) / gEyeClear) : 1.0;
      if (hit) {
        lifted = uShow.x * (fur / max(uFur, 1e-4)) * lift * max(1.0 - across, 0.0);
      } else {
        // Along the outline the spikes are counted round the head's middle, so each one is a clean needle pointing outwards.
        float pitch = uSpike.x * uBallR;
        float round_ = atan(ro.x, ro.y) * headR / pitch;
        float one = floor(round_ + 0.5);
        float above = max(nearest - EDGE, 0.0);
        float tall = fur * furLift(where, hash2(vec2(one, 77.0)));
        float gap = spikeGap(abs(round_ - one) * pitch * length(ro.xy) / headR, above, tall);
        // None where the neck is behind, and none round a sprout.
        float spike = needles * (1.0 - smoothstep(0.0, 1.2 * px, gap)) * (1.0 - bodyAlpha) * smoothstep(2.0 * px, 5.0 * px, tall);
        spike *= smoothstep(0.0, 0.008, sprout.x);
        if (spike > headAlpha) {
          headAlpha = spike;
          lifted = clamp(above / fur, 0.0, 1.0);
        }
      }
    }
  }
  // What grows out of the head lies behind it and over the body. It runs softly into the head's outline.
  float joined = hit ? sprout.x : smin(sprout.x, nearest - EDGE, uBlobs.y + 0.004);
  float edge = max(EDGE, 1.2 * px);
  float sproutAlpha = uBlobs.x * (1.0 - smoothstep(-edge, 0.0, joined));
  // The head's half sizes, for placing colour.
  vec3 headHalf = vec3(uHead.x, uHead.y, 1.16 * uHead.x);
  if (sproutAlpha > 0.0) {
    // One flat tone of the head's colour where it stands, paler towards its tip.
    vec3 at = turn * (vec3(ro.xy, 0.0) - pivot) + pivot;
    vec3 tone = mix(headColour(unstretch(at) / headHalf, 0.0), vec3(1.0), 0.25 * sprout.y);
    paint = tone * sproutAlpha + paint * (1.0 - sproutAlpha);
    alpha = sproutAlpha + alpha * (1.0 - sproutAlpha);
  }
  if (headAlpha > 0.0) {
    // The ball's own frame, which spins. Its colours and eyes ride on it.
    vec3 spun = gSpin * local;
    vec3 share = mix(unstretch(local), spun, gShape) / headHalf;
    // The smooth facing sets the rim and the colour. The bumps are lit separately.
    // The ball's facing comes from its own shape, so a gem's faces and a cube's sides catch the light.
    vec3 ballN = gShape > 0.01 ? ballNormalAt(spun) * gSpin : normalize(local + 1e-5);
    vec3 normal = normalize(mix(headNormal(local), ballN, gShape));
    float facing = clamp((normal * turn).z, 0.0, 1.0);
    float rim = hit ? 1.0 - facing : 1.0;
    gNormal = normal * turn;
    gFacing = hit ? facing : 0.0;
    gHeadShare = share;
    // The head hides the body behind it completely, even where its own edge pales.
    float cover = headAlpha;

    // Near a sprout the head keeps its full colour, so the two read as one piece.
    float rooted = uBlobs.x * (1.0 - smoothstep(0.0, 0.03, sprout.x));
    vec3 headColor = headColour(share, rim * (1.0 - rooted));
    // The crown pales towards its outline.
    headAlpha *= 1.0 - 0.45 * (1.0 - rooted) * rim * rim * smoothstep(-0.5, 0.5, share.y);
    // A softer edge fades the whole head out towards its outline, and lets what is behind show through the fade.
    headAlpha *= 1.0 - hazy * (1.0 - rooted) * pow(rim, mix(4.0, 1.3, hazy));
    cover = mix(cover, headAlpha, hazy);

    // No lamp falls on the ball. A spike gives off more of its own light the higher it stands.
    headColor = mix(headColor, vec3(1.0), 0.6 * lifted);
    // The ball's own look, once the head has become it: its shape's faces, its surface, and a charge that builds.
    if (gShape > 0.01) {
      vec3 vn = normal * turn;
      vec3 sun = normalize(vec3(-0.45, 0.65, 0.62));
      float lit = clamp(dot(vn, sun), 0.0, 1.0);
      vec3 ball = headColor;
      // Any shape but the round one is lit a little, so its faces and edges read.
      if (uBallShape > 0.5) ball *= 0.78 + 0.34 * lit;
      // A gem's faces are flat, so each face takes one clear tone of light.
      if (uBallShape > 1.5 && uBallShape < 2.5) ball *= 0.62 + 0.55 * floor(lit * 5.0) / 4.0;
      vec3 b = spun / max(uBallR, 1e-4);
      float t = uBallMove.y;
      if (uBallSurface > 0.5 && uBallSurface < 1.5) {
        // Glass: the colour seen through it, a bright rim and a sharp highlight.
        float fres = pow(1.0 - clamp(vn.z, 0.0, 1.0), 3.0);
        float spec = pow(max(dot(reflect(-sun, vn), vec3(0.0, 0.0, 1.0)), 0.0), 60.0);
        float band = smoothstep(0.08, 0.0, abs(b.y + 0.35 + 0.08 * sin(3.0 * b.x + t)));
        ball = ball * 0.62 + 0.12 + vec3(0.65) * fres + vec3(1.0) * spec + 0.18 * band;
      } else if (uBallSurface > 1.5 && uBallSurface < 2.5) {
        // Bubbles rising inside.
        float rings = 0.0;
        float fills = 0.0;
        for (int i = 0; i < 7; i++) {
          float fi = float(i);
          float h = fract(sin(fi * 91.7) * 4375.85);
          vec2 c = vec2(h * 1.5 - 0.75, fract(t * (0.12 + 0.08 * h) + h * 3.1) * 2.6 - 1.3);
          float r = 0.07 + 0.08 * fract(h * 7.3);
          float d = length(b.xy - c);
          rings = max(rings, smoothstep(0.025, 0.0, abs(d - r)));
          fills = max(fills, smoothstep(r, r - 0.03, d));
        }
        ball = ball * 0.85 + 0.15 + vec3(0.55) * rings + vec3(0.12) * fills;
      } else if (uBallSurface > 2.5 && uBallSurface < 3.5) {
        // Circuit: glowing tracks and pads on a dark shell, with light running along them.
        vec2 g = b.xy * 3.2 + b.z * 1.3;
        vec2 cell = floor(g);
        vec2 f = fract(g);
        float pick = fract(sin(dot(cell, vec2(12.9, 78.2))) * 43758.5);
        float track = pick < 0.5 ? smoothstep(0.06, 0.0, abs(f.x - 0.5)) : smoothstep(0.06, 0.0, abs(f.y - 0.5));
        float pad = smoothstep(0.14, 0.08, length(f - 0.5)) * step(0.7, pick);
        float run = 0.5 + 0.5 * sin(dot(cell, vec2(1.7, 2.3)) - t * 5.0);
        vec3 shell = mix(vec3(0.04, 0.08, 0.14), ball * 0.35, 0.4);
        ball = shell + vec3(0.25, 0.95, 1.0) * max(track, pad) * (0.45 + 0.75 * run);
      } else if (uBallSurface > 3.5 && uBallSurface < 4.5) {
        // Galaxy: deep space with a soft swirl of colour and twinkling stars.
        float swirl = sin(3.0 * b.x + 2.0 * sin(2.0 * b.y + t * 0.3)) * sin(2.5 * b.y - 1.5 * b.z + t * 0.2);
        vec3 space = mix(vec3(0.03, 0.02, 0.12), vec3(0.35, 0.12, 0.55), 0.5 + 0.5 * swirl);
        space = mix(space, vec3(0.1, 0.35, 0.75), 0.3 * smoothstep(0.2, 0.9, sin(4.0 * b.x - 3.0 * b.y + t * 0.4)));
        vec2 sc = floor(b.xy * 9.0 + b.z * 3.0);
        float star = step(0.82, fract(sin(dot(sc, vec2(41.3, 289.1))) * 43758.5));
        vec2 sf = fract(b.xy * 9.0 + b.z * 3.0) - 0.5 - 0.25 * (vec2(fract(sin(dot(sc, vec2(3.1, 7.7))) * 917.3), fract(sin(dot(sc, vec2(5.3, 1.9))) * 517.1)) - 0.5);
        float twinkle = 0.5 + 0.5 * sin(t * 3.0 + dot(sc, vec2(7.1, 3.7)));
        float glint = smoothstep(0.16, 0.0, length(sf)) + 0.5 * smoothstep(0.03, 0.0, min(abs(sf.x), abs(sf.y))) * smoothstep(0.3, 0.0, length(sf));
        ball = space + vec3(1.0, 0.95, 0.85) * star * glint * (0.6 + 0.4 * twinkle);
      } else if (uBallSurface > 4.5) {
        // Magma: dark rock split by glowing cracks that pulse.
        vec4 v = lookVoronoi(b.xy * 2.6 + vec2(b.z * 1.1, t * 0.05));
        float crack = smoothstep(0.09, 0.0, v.y);
        float heat = 0.6 + 0.4 * sin(t * 2.0 + v.z * 3.0);
        vec3 rock = mix(vec3(0.08, 0.05, 0.05), vec3(0.22, 0.12, 0.1), lit);
        ball = rock + vec3(1.0, 0.45, 0.08) * crack * heat + vec3(1.0, 0.85, 0.3) * crack * crack * heat * 0.5;
      }
      // Charging: the ball fills with light while it works, and a bright band sweeps up it.
      if (uBallMove.x > 4.5) {
        float charge = uBallMove.z;
        float sweep = smoothstep(0.12, 0.0, abs(b.y - mix(-1.1, 1.1, fract(t * 0.6))));
        ball = mix(ball, vec3(1.0), 0.45 * charge) + vec3(0.5) * sweep * (0.3 + 0.7 * charge);
      }
      headColor = mix(headColor, ball, gShape);
    }
    if (hit && (gSpin * normal).z > 0.0) {
      float aa = 1.5 * px / eyeScale;
      vec2 left = eye(spun.xy / eyeScale - eyeLeft, -1.0, uOpen.x, aa);
      vec2 right = eye(spun.xy / eyeScale - eyeRight, 1.0, uOpen.y, aa);
      float glow = max(left.y, right.y) * uGlow * facing;
      float core = max(left.x, right.x);
      // The mouth, below the eyes, sliding with them a little as they look. Gone on the ball.
      float shownMouth = uMouth.w * (1.0 - gShape);
      if (shownMouth > 0.001) {
        vec2 mouthAt = vec2(uGaze.x * 0.6, eyeY - uMouthForm.z);
        vec2 m = mouth(spun.xy - mouthAt, 1.5 * px);
        core = max(core, m.x * shownMouth);
        glow = max(glow, m.y * 0.6 * uGlow * facing * shownMouth);
      }
      headColor = mix(headColor, vec3(1.0), clamp(glow * 0.75, 0.0, 1.0));
      headColor = mix(headColor, vec3(1.0), core);
      headAlpha = max(headAlpha, core);
      gEyeCore = core;
    }
    paint = headColor * headAlpha + paint * (1.0 - cover);
    alpha = headAlpha + alpha * (1.0 - cover);
    gHeadCover = cover;
  }

  // Orbiting: three small lights circle the ball, behind it on the far side of their path.
  if (uBallMove.x > 3.5 && uBallMove.x < 4.5 && gShape > 0.5) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float ang = uBallMove.y * (1.6 + 0.3 * fi) + fi * 2.094;
      vec2 c = headAt.xy + vec2(cos(ang) * 1.75, sin(ang) * 0.45 + 0.1 * (fi - 1.0)) * uBallR * max(uBallBound.y, 1.0);
      float front = step(0.0, -sin(ang));
      float dot_ = (1.0 - smoothstep(0.016, 0.02, length(p - c))) * gShape;
      float halo = (1.0 - smoothstep(0.0, 0.05, length(p - c))) * 0.6 * gShape;
      float show = max(dot_, halo) * (front > 0.5 ? 1.0 : 1.0 - headAlpha);
      vec3 col = mix(vec3(1.0, 0.85, 0.45), vec3(1.0), dot_);
      paint = col * show + paint * (1.0 - show);
      alpha = show + alpha * (1.0 - show);
    }
  }

  // The hands, over everything. They go while the figure gathers into the ball, and the portrait has none.
  float handDist = 1.0;
  vec3 handNormal = vec3(0.0, 0.0, 1.0);
  float handCover = 0.0;
  vec4 handHome = vec4(0.0);
  float handSide = 1.0;
  if (uFace < 0.5) {
    float keep = 1.0 - smoothstep(0.0, 0.3, uBall);
    float dR;
    float dL;
    vec3 nR;
    vec3 nL;
    vec4 right = handLayer(p, uHandR, uFingerR, uThumbR * vec4(1.0, 1.0, 1.0, keep), -1.0, px, dR, nR);
    vec4 left = handLayer(p, uHandL, uFingerL, uThumbL * vec4(1.0, 1.0, 1.0, keep), 1.0, px, dL, nL);
    // The nearest hand's distance counts even outside its cover, so outline looks draw a stroke round a lone hand.
    handDist = min(dR, dL);
    for (int k = 0; k < 2; k++) {
      vec4 h = k == 0 ? right : left;
      if (h.a > 0.0) {
        paint = h.rgb + paint * (1.0 - h.a);
        alpha = h.a + alpha * (1.0 - h.a);
        // The left hand is painted over the right, so on a tie the left is the one seen.
        if (h.a >= handCover) {
          handCover = h.a;
          handDist = k == 0 ? dR : dL;
          handNormal = k == 0 ? nR : nL;
          handHome = k == 0 ? uHandR : uHandL;
          handSide = k == 0 ? -1.0 : 1.0;
        }
      }
    }
  }

  if (uLook < 0.5) {
    gl_FragColor = vec4(paint, alpha);
    return;
  }
  Look L;
  L.paint = paint;
  L.alpha = alpha;
  L.colour = alpha > 1e-4 ? paint / alpha : vec3(0.0);
  // A look's dots, strokes and grain are painted on the figure, not on the glass in front of it: they are read where
  // the pixel is on the head (turning with it), on the body (moving with it) or on a hand, so they move as it moves.
  // Kept in pixels, so a pattern's size on screen stays as it was.
  vec2 on = gHeadCover > 0.5 ? gHeadShare.xy * headR : gBodyAt;
  if (handCover > 0.5) on = handLocal(p, handHome, handSide) + vec2(3.1, 1.7);
  L.on = on;
  L.frag = on / px + 0.5 * uRes;
  L.screen = gl_FragCoord.xy;
  L.res = uRes;
  L.px = px;
  L.p = p;
  // The body is flat. For light it is bent round like part of a ball, as the waves are.
  L.normal = gHeadCover > 0.5 ? gNormal : waveAt(p);
  L.facing = gHeadCover > 0.5 ? gFacing : clamp(L.normal.z, 0.0, 1.0);
  L.head = gHeadCover;
  L.body = bodyAlpha * (1.0 - gHeadCover);
  L.headDist = gHeadDist;
  L.bodyDist = gBodyDist;
  L.eye = gEyeCore;
  L.share = gHeadShare;
  L.bodyAt = gBodyAt;
  L.size = headR;
  L.time = uClock;
  // A hand reads to the looks as a piece of body with an outline of its own.
  if (handCover > 0.5) {
    L.head = 0.0;
    L.body = handCover;
    L.bodyDist = handDist;
    L.normal = handNormal;
    L.facing = clamp(handNormal.z, 0.0, 1.0);
    L.eye = 0.0;
  } else if (handDist < 0.03) {
    L.bodyDist = min(L.bodyDist, handDist);
  }
  vec4 looked = lookPaint(L);
  gl_FragColor = vec4(looked.rgb * looked.a, looked.a);
}
`;
