// Every look by name. 0 is none: the figure as Visi draws it.
import { EASY_LOOKS } from "./easy.ts";
import { OUTLINE_LOOKS } from "./outline.ts";
import { PAINT_LOOKS } from "./paint.ts";

export const LOOKS = { none: 0, ...EASY_LOOKS, ...OUTLINE_LOOKS, ...PAINT_LOOKS } as const;
export type LookName = keyof typeof LOOKS;
export const LOOK_NAMES = Object.keys(LOOKS) as LookName[];
/** Which tier each look is in, for a picker. */
export const LOOK_TIERS = { easy: Object.keys(EASY_LOOKS), outline: Object.keys(OUTLINE_LOOKS), paint: Object.keys(PAINT_LOOKS) } as Record<"easy" | "outline" | "paint", LookName[]>;
