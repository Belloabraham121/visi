// The outline looks. Each has a number (see outline.ts) and is drawn by lookOutlined below.
// coordOutline may move a pixel to a coarser grid before the figure is drawn (pixel art does).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const OUTLINE_GLSL = /* glsl */ `
vec2 coordOutline(float id, vec2 frag) {
  return frag;
}

vec4 lookOutlined(float id, Look L) {
  return vec4(L.colour, L.alpha);
}
`;
