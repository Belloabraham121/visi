// The outline looks by name, with the number the shader knows each by.
export const OUTLINE_LOOKS = {
  manga: 20,
  "ink-line": 21,
  woodcut: 22,
  charcoal: 23,
  "ink-wash": 24,
} as const satisfies Record<string, number>;
