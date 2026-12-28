// Pixel-identical figure-only shader for incantly-mascot/lite (zero runtime imports).
// Keeps 100% of the head raymarch, glowing eyes/lids, mouth, neck/body, flowing color ramp,
// glow, breathing, and fine fur spikes. Ball morphing, hands, sprouts, and art styles
// lazily load the full renderer on demand.

export const VERTEX_LITE = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENT_LITE = /* glsl */ `
precision highp float;
uniform vec2 uRes;
uniform sampler2D uOutline;
uniform vec2 uRange;
uniform vec4 uHead;
uniform float uDrift;
uniform vec4 uEye;
uniform float uPill;
uniform vec4 uBody;
uniform vec2 uShow;
uniform float uUnit;
uniform float uLift;
uniform float uFace;
uniform vec3 uTurn;
uniform vec2 uOpen;
uniform float uEyeSize;
uniform vec4 uEyeForm;
uniform vec4 uLids;
uniform float uSag;
uniform float uFur;
uniform float uGlow;
uniform float uSoft;
uniform float uBreath;
uniform vec2 uGaze;
uniform float uSway;
uniform float uZoom;
uniform vec2 uWide;
uniform float uTall;
uniform float uChin;
uniform vec2 uReach;
uniform float uBallR;
uniform vec4 uWaveA;
uniform vec4 uWaveB;
uniform float uRag;
uniform vec3 uSpike;
uniform vec4 uMouth;
uniform vec4 uMouthForm;
uniform vec3 uRamp[6];
uniform float uSlide;
uniform vec3 uFlowed;
uniform vec3 uFlow;
uniform vec4 uPatch[10];
uniform vec3 uPatchColor[10];

const float SPIKE_FILL = 0.92;

vec3 rampAt(float along) {
  float t = clamp(along, 0.0, 1.0) * 5.0;
  vec3 color = uRamp[0];
  for (int i = 1; i < 6; i++) {
    color = mix(color, uRamp[i], clamp(t - float(i) + 1.0, 0.0, 1.0));
  }
  return color;
}

float rampPlace(vec3 local, float rim) {
  float twist = uFlow.z * 0.9 * sin(uFlowed.z * 1.7 - 2.4 * length(local.xy));
  float c = cos(twist), s = sin(twist);
  vec2 at = vec2(c * local.x - s * local.y, s * local.x + c * local.y);
  float slide = uSlide * (uFlow.x * sin(3.2 * at.x - 3.0 * uFlowed.x + 1.3 * at.y)
    + uFlow.y * sin(3.2 * at.y - 3.0 * uFlowed.y + 1.1 * at.x)
    + 0.35 * sin(uFlowed.z * 1.3 + 2.0 * at.x));
  return (1.0 - at.y) * 0.5 - 0.1 * rim * rim + slide;
}

vec3 headColour(vec3 local, float rim) {
  vec3 color = rampAt(rampPlace(local, rim));
  float jaw = 0.8 * rim * rim * rim * smoothstep(0.1, -0.8, local.y);
  return mix(color, uRamp[5], jaw);
}

vec3 bodyColour(vec2 p) {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 10; i++) {
    vec2 d = p - uPatch[i].xy;
    float w = exp(-dot(d, d) / (uPatch[i].z * uPatch[i].z));
    sum += uPatchColor[i] * w;
    total += w;
  }
  return sum / max(total, 1e-5);
}

float hash2(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float smax(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
  return mix(b, a, h) + k * h * (1.0 - h);
}

vec4 spikeNear(vec3 dir) {
  float gap = uSpike.x;
  float row = floor(asin(clamp(dir.y, -1.0, 1.0)) / gap + 0.5);
  float lat = clamp(row * gap, -1.5708, 1.5708);
  float count = max(floor(6.2832 * cos(lat) / gap + 0.5), 1.0);
  float pace = 6.2832 / count;
  float shift = mod(row, 2.0) * 0.5 * pace;
  float col = floor((atan(dir.z, dir.x) - shift) / pace + 0.5);
  float lon = col * pace + shift;
  return vec4(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon), hash2(vec2(row + 61.0, mod(col, count) + 17.0)));
}

float waveLift(vec3 middle, float own, vec4 wave) {
  float bend = 0.07 * sin(dot(middle, vec3(3.1, -2.3, 1.7)) * 2.0 + 1.3 * wave.w)
    + 0.04 * sin(dot(middle, vec3(-2.2, 4.1, 3.3)) * 2.6);
  float behind = wave.w - dot(middle, wave.xyz) + uRag * (bend + (own - 0.5) * 2.4 * uSpike.x);
  float len = uSpike.z * mix(0.7, 1.1, fract(own * 7.31));
  float up = smoothstep(0.0, 1.5 * uSpike.x + 0.02, behind);
  float down = 1.0 - smoothstep(0.5 * len, len, behind);
  return up * down * (0.75 + 0.25 * exp(-behind / (0.3 * len + 0.02)));
}

float furLift(vec3 middle, float own) {
  return 0.06 + 0.94 * max(waveLift(middle, own, uWaveA), waveLift(middle, own, uWaveB));
}

float spikeGap(float across, float above, float tall) {
  if (tall <= 1e-5) return above;
  float wide = 0.5 * SPIKE_FILL * uSpike.x * uBallR;
  float side = (across / wide + above / tall - 1.0) * wide * tall / sqrt(wide * wide + tall * tall);
  return min(above, side);
}

mat3 turnMatrix(vec3 turn) {
  float cy = cos(turn.x), sy = -sin(turn.x);
  float cp = cos(turn.y), sp = -sin(turn.y);
  float cr = cos(turn.z), sr = sin(turn.z);
  mat3 yaw = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 pitch = mat3(1.0, 0.0, 0.0, 0.0, cp, -sp, 0.0, sp, cp);
  mat3 roll = mat3(cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0);
  return roll * yaw * pitch;
}

float tableAt(float along, float v) {
  float u = mix(0.5, 511.5, clamp(along, 0.0, 1.0)) / 512.0;
  vec4 texel = texture2D(uOutline, vec2(u, v));
  return (texel.r * 65280.0 + texel.g * 255.0) / 65535.0;
}

float headWidth(float y) {
  return sqrt(tableAt((y + uHead.y) / (2.0 * uHead.y), (0.5 + uChin) / 3.0) * uRange.x);
}

float bodyWidth(float y) {
  float own = tableAt((y - uBody.y) / (uBody.x - uBody.y), 5.0 / 6.0) * uRange.y;
  return uBody.z + (own - uBody.z) * uWide.y;
}

vec2 depthAt(float y) {
  float share = y / uHead.y;
  return vec2(
    uHead.w * mix(0.96, 1.04, smoothstep(-0.64, 0.43, share)),
    uDrift * mix(1.0, -1.0, smoothstep(-0.75, 0.64, share)));
}

float headSquareSlope(float y) {
  float reach = 0.032 * uHead.y;
  float low = max(y - reach, -uHead.y);
  float high = min(y + reach, uHead.y);
  float a = headWidth(low);
  float b = headWidth(high);
  return (b * b - a * a) / (high - low);
}

vec3 unstretch(vec3 p) {
  return vec3(p.x, uHead.z + (p.y - uHead.z) / uTall, p.z);
}

float headDistance(vec3 p) {
  p = unstretch(p);
  float y = clamp(p.y, -uHead.y, uHead.y);
  float w = headWidth(y);
  float lean = headSquareSlope(y);
  vec2 depth = depthAt(y);
  float r = length(vec2(p.x / uWide.x, (p.z - depth.y) / depth.x));
  float d = (r * r - w * w) / max(sqrt(4.0 * r * r + lean * lean), 1e-4) * min(min(depth.x, uWide.x), min(uTall, 1.0));
  float past = abs(p.y) - uHead.y;
  return past > 0.0 ? length(vec2(max(d, 0.0), past)) : d;
}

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

float roundBox(vec2 p, vec2 half_, float radius) {
  vec2 q = abs(p) - half_ + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float bodyDistance(vec2 p, float top) {
  float past = p.y - top;
  if (past > 0.0) return length(vec2(p.x, past)) - bodyWidth(top);
  float w = bodyWidth(p.y);
  float slope = (bodyWidth(p.y + 0.004) - bodyWidth(p.y - 0.004)) / 0.008;
  return (abs(p.x) - w) / sqrt(1.0 + slope * slope);
}

vec3 waveAt(vec2 fig) {
  return normalize(vec3(fig.x * 1.7, (fig.y - uBody.x + 0.05) * 2.3, 0.5));
}

vec2 eye(vec2 at, float side, float open, float aa) {
  vec2 own = uEye.zw * uEyeSize * (1.0 + uEyeForm.w * (side > 0.0 ? 1.0 : -0.4));
  float mean = sqrt(own.x * own.y);
  float lean = -side * uEyeForm.z * open;
  float c = cos(lean), s = sin(lean);
  at = mat2(c, s, -s, c) * at;
  vec2 half_ = vec2(mix(max(own.x, 1.2 * mean), own.x * uEyeForm.x, open), mix(0.16 * mean, own.y * uEyeForm.y, open));
  float box = roundBox(at, half_, min(half_.x, half_.y));
  float oval = (length(at / half_) - 1.0) * min(half_.x, half_.y);
  float awake = smoothstep(0.2, 0.8, open);
  float d = mix(box, mix(oval, box, uPill), awake);
  float out_ = side * at.x / own.x;
  float rise = own.y / 1.22;
  float upper = at.y - rise * (mix(2.0, uLids.x, awake) + uLids.y * out_);
  float lower = rise * (uLids.w * out_ - mix(2.0, uLids.z, awake)) - at.y;
  float blend = 0.25 * min(own.x, rise);
  d = smax(smax(d, upper, blend), lower, blend);
  return vec2(1.0 - smoothstep(-aa, aa, d), exp(-max(d, 0.0) / (0.6 * mean)));
}

float mouthSegment(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

vec2 mouth(vec2 at, float aa) {
  float w = max(uMouth.z, 1e-3);
  float open = clamp(uMouth.x, 0.0, 1.0) * (1.0 - 0.6 * uMouthForm.w);
  float curve = clamp(uMouth.y, -1.0, 1.0);
  float round_ = clamp(uMouthForm.x, 0.0, 1.0);
  float wide = w * mix(1.0, 0.55, round_);
  float u = clamp(at.x / wide, -1.0, 1.0);
  float bow = 1.0 - u * u;
  float lift = curve * 0.38 * wide;
  float mid = lift * (u * u - 0.35);
  float thick = 0.13 * w;
  float tall = open * w * mix(1.15, 1.0, round_);
  float smileOpen = max(curve, 0.0) * (1.0 - round_);
  float frownOpen = max(-curve, 0.0) * (1.0 - round_);
  float top = mid + tall * pow(bow, 0.6) * mix(0.5, 0.12, smileOpen) * mix(1.0, 1.6, frownOpen);
  float low = mid - tall * pow(bow, 0.6) * mix(0.5, 1.0, smileOpen) * mix(1.0, 0.25, frownOpen);
  float over = abs(at.x) - wide;
  float inside = max(at.y - top, low - at.y);
  float d = length(max(vec2(over, inside), 0.0)) + min(max(over, inside), 0.0) - thick;
  float oh = max(tall * 0.9 + thick, thick * 1.6);
  float ring = (length(at / vec2(wide * 0.75 + thick, oh)) - 1.0) * min(wide, oh);
  d = mix(d, ring, round_);
  float lines = clamp(uMouthForm.y, 0.0, 1.0) * (1.0 - round_);
  if (lines > 0.01) {
    float s = sign(at.x + 1e-5);
    vec2 corner = vec2(s * wide, lift * 0.65);
    vec2 b = corner + vec2(s * 0.1 * w, 0.3 * w) * lines;
    float along = clamp(dot(at - corner, b - corner) / max(dot(b - corner, b - corner), 1e-8), 0.0, 1.0);
    float cheek = mouthSegment(at, corner, b, thick * mix(1.0, 0.7, along));
    float k = 0.06 * w;
    float h = clamp(0.5 + 0.5 * (cheek - d) / k, 0.0, 1.0);
    d = mix(cheek, d, h) - k * h * (1.0 - h);
  }
  return vec2(1.0 - smoothstep(-aa, aa, d), exp(-max(d, 0.0) / (0.35 * w)));
}

vec4 bodyLayer(vec2 p, vec3 headAt, vec3 pivot, float soft, float needles, float px) {
  if (uFace > 0.5) return vec4(0.0);
  float top = uBody.x;
  vec2 bp = p;
  bp.x -= uSway * smoothstep(top - 0.58, top - 0.13, p.y);
  vec2 nape = pivot.xy + headAt.xy;
  float bend = top - 0.19;
  float up = clamp((p.y - bend) / (nape.y - bend), 0.0, 1.0);
  bp.x -= (nape.x - uSway) * up * up * (3.0 - 2.0 * up);
  bp.y -= uBreath * 0.004 * smoothstep(top - 0.03, top - 0.33, p.y);
  bp.y += uSag * smoothstep(0.7 * uBody.z, max(0.85 * uBody.w, uBody.z + 0.05), abs(bp.x));
  bp.y += max(top - nape.y, 0.0);
  float capY = max(nape.y, top);
  float bd = bodyDistance(bp, capY);
  vec2 cp = bp;
  float bodyAlpha = 1.0 - smoothstep(-soft, soft * 0.25, bd);
  float fade = smoothstep(top - 0.45, top - 0.23, p.y);
  bodyAlpha *= fade;
  {
    vec2 middle = vec2(0.0, top - 0.23);
    float twist = uFlow.z * 0.5 * sin(uFlowed.z * 1.7 - 5.0 * length(cp - middle));
    cp += 0.07 * vec2(
      uFlow.x * sin(7.0 * cp.x - 3.0 * uFlowed.x + 3.0 * cp.y) - twist * (cp.y - middle.y),
      uFlow.y * sin(7.0 * cp.y - 3.0 * uFlowed.y + 3.0 * cp.x) + twist * cp.x);
  }
  vec3 bodyColor = bodyColour(cp);
  float fur = uFur;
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
      bodyColor = mix(bodyColor, vec3(1.0), 0.6 * uShow.x * lift * max(1.0 - off, 0.0) * smoothstep(0.0, -2.0 * pitch, bd));
    }
  }
  return vec4(bodyColor * bodyAlpha, bodyAlpha);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uUnit - vec2(0.0, uLift);
  vec2 root = uFace > 0.5 ? vec2(0.0) : vec2(0.0, uBody.x - 0.13);
  float zoom = uFace > 0.5 ? mix(1.0, uZoom, 0.25) : uZoom;
  p = (p - root) / zoom + root;
  float px = 1.0 / (uUnit * zoom);
  float soft = 0.0025 * pow(2.0 * uSoft, 1.5);
  float needles = 1.0 - smoothstep(0.0025, 0.012, soft);
  float hazy = smoothstep(0.0025, 0.037, soft);

  mat3 turn = turnMatrix(uTurn);
  float eyeY = uHead.z + (uEye.y - uHead.z) * uTall;
  vec2 eyeLeft = uGaze + vec2(-uEye.x * uWide.x, eyeY);
  vec2 eyeRight = uGaze + vec2(uEye.x * uWide.x, eyeY);
  float eyeClear = 1.1 * max(uEye.z * uEyeForm.x, uEye.w * uEyeForm.y) * uEyeSize + 0.012;
  vec3 headAt = vec3(uSway + uReach.x, uReach.y, 0.0);
  vec3 pivot = vec3(0.0, uHead.z, 0.0);
  if (uFace > 0.5) headAt.xy = (pivot * turn - pivot).xy;

  vec4 body = bodyLayer(p, headAt, pivot, soft, needles, px);
  vec3 paint = body.rgb;
  float bodyAlpha = body.a;
  float alpha = bodyAlpha;

  const float START = 0.38;
  const float STRIDE = 0.008;
  float EDGE = min(soft * 0.6, 0.004);
  vec3 ro = vec3(p - headAt.xy, START);
  float t = 0.0;
  float nearest = 1.0;
  bool hit = false;
  vec3 local = vec3(0.0);
  vec3 closest = vec3(0.0);
  float headAlpha = 0.0;
  float lifted = 0.0;
  float headR = sqrt(uHead.x * uHead.y);
  float headReach = 1.2 * length(vec2(uHead.x * max(uWide.x, 1.04 * uHead.w), uHead.y * max(uTall, 1.0))) + 0.4 * abs(uHead.z) + uFur + 0.04;
  if (dot(ro.xy, ro.xy) < headReach * headReach) {
    for (int i = 0; i < 160; i++) {
      local = turn * (ro - vec3(0.0, 0.0, t) - pivot) + pivot;
      float d = headDistance(local) + EDGE;
      if (d < nearest) { nearest = d; closest = local; }
      if (d < 0.0004) { hit = true; break; }
      t += max(d * 0.6, STRIDE);
      if (t > 2.0 * START) break;
    }
    if (hit) {
      for (int i = 0; i < 3; i++) {
        t += headDistance(local) + EDGE;
        local = turn * (ro - vec3(0.0, 0.0, t) - pivot) + pivot;
      }
    }
    if (!hit) local = closest;
    headAlpha = hit ? 1.0 : 1.0 - smoothstep(0.0, EDGE, nearest);
    float fur = uFur;
    if (fur > 0.0 && (hit || nearest < fur + EDGE + 2.0 * px)) {
      vec3 dir = normalize(unstretch(local) + 1e-5);
      vec4 near = spikeNear(dir);
      float across = length(dir - near.xyz) / (0.5 * SPIKE_FILL * uSpike.x);
      vec3 where = waveAt(p);
      float lift = furLift(where, near.w);
      lift *= hit ? smoothstep(1.0, 1.7, min(length(local.xy - eyeLeft), length(local.xy - eyeRight)) / eyeClear) : 1.0;
      if (hit) {
        lifted = uShow.x * lift * max(1.0 - across, 0.0);
      } else {
        float pitch = uSpike.x * uBallR;
        float round_ = atan(ro.x, ro.y) * headR / pitch;
        float one = floor(round_ + 0.5);
        float above = max(nearest - EDGE, 0.0);
        float tall = fur * furLift(where, hash2(vec2(one, 77.0)));
        float gap = spikeGap(abs(round_ - one) * pitch * length(ro.xy) / headR, above, tall);
        float spike = needles * (1.0 - smoothstep(0.0, 1.2 * px, gap)) * (1.0 - bodyAlpha) * smoothstep(2.0 * px, 5.0 * px, tall);
        if (spike > headAlpha) {
          headAlpha = spike;
          lifted = clamp(above / fur, 0.0, 1.0);
        }
      }
    }
  }
  vec3 headHalf = vec3(uHead.x, uHead.y, 1.16 * uHead.x);
  if (headAlpha > 0.0) {
    vec3 share = unstretch(local) / headHalf;
    vec3 normal = headNormal(local);
    float facing = clamp((normal * turn).z, 0.0, 1.0);
    float rim = hit ? 1.0 - facing : 1.0;
    float cover = headAlpha;
    vec3 headColor = headColour(share, rim);
    headAlpha *= 1.0 - 0.45 * rim * rim * smoothstep(-0.5, 0.5, share.y);
    headAlpha *= 1.0 - hazy * pow(rim, mix(4.0, 1.3, hazy));
    cover = mix(cover, headAlpha, hazy);
    headColor = mix(headColor, vec3(1.0), 0.6 * lifted);
    if (hit && normal.z > 0.0) {
      float aa = 1.5 * px;
      vec2 left = eye(local.xy - eyeLeft, -1.0, uOpen.x, aa);
      vec2 right = eye(local.xy - eyeRight, 1.0, uOpen.y, aa);
      float glow = max(left.y, right.y) * uGlow * facing;
      float core = max(left.x, right.x);
      if (uMouth.w > 0.001) {
        vec2 mouthAt = vec2(uGaze.x * 0.6, eyeY - uMouthForm.z);
        vec2 m = mouth(local.xy - mouthAt, 1.5 * px);
        core = max(core, m.x * uMouth.w);
        glow = max(glow, m.y * 0.6 * uGlow * facing * uMouth.w);
      }
      headColor = mix(headColor, vec3(1.0), clamp(glow * 0.75, 0.0, 1.0));
      headColor = mix(headColor, vec3(1.0), core);
      headAlpha = max(headAlpha, core);
    }
    paint = headColor * headAlpha + paint * (1.0 - cover);
    alpha = headAlpha + alpha * (1.0 - cover);
  }
  gl_FragColor = vec4(paint, alpha);
}
`;
