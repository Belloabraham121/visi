// The paint looks. Each has a number (see paint.ts) and is drawn by lookPainted below.
// coordPaint may move a pixel to a coarser grid before the figure is drawn (pixel art does).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const PAINT_GLSL = /* glsl */ `
vec2 coordPaint(float id, vec2 frag) {
  return frag;
}

vec4 lookPainted(float id, Look L) {
  return vec4(L.colour, L.alpha);
}
`;
