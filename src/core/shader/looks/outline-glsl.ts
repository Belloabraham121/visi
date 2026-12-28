// Outline tier trimmed to active styles (none currently active in Incantly).
export const OUTLINE_GLSL = /* glsl */ `
vec2 coordOutline(float id, vec2 frag) { return frag; }
vec4 lookOutlined(float id, Look L) { return vec4(L.colour, L.alpha); }
`;
