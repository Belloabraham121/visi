// The easy looks. Each has a number (see easy.ts) and is drawn by lookEasy below.
// coordEasy may move a pixel to a coarser grid before the figure is drawn (pixel art does).
// Only GLSL ES 1.00 (WebGL 1): loops with constant bounds, no integer bit operations, no dynamic indexing.
export const EASY_GLSL = /* glsl */ `
vec2 coordEasy(float id, vec2 frag) {
  return frag;
}

vec4 lookEasy(float id, Look L) {
  return vec4(L.colour, L.alpha);
}
`;
