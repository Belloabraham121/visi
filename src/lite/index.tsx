"use client";
import { useEffect, useRef, type CanvasHTMLAttributes } from "react";
import type { MountOptions, Mounted } from "../core/render.ts";
import type { IncantlyState } from "../core/state.ts";
import { mountLite } from "./render.ts";

export { createIncantly } from "./state.ts";
export { FEELING_NAMES } from "./feel.ts";
export { FIGURE_NAMES } from "../core/parts/figure.ts";
export { HEAD_NAMES } from "../core/parts/heads.ts";
export { BODY_NAMES } from "../core/parts/bodies.ts";
export type { HeadName } from "../core/parts/heads.ts";
export type { BodyName } from "../core/parts/bodies.ts";
export type { FigureName } from "../core/parts/figure.ts";
export type { FeelingName } from "../core/feelings.ts";
export type { Colours } from "../core/colours.ts";
export type { LookName } from "../core/shader/looks/index.ts";

export type IncantlyProps = Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "children"> &
  MountOptions & {
    incantly: { readonly state: IncantlyState };
  };

export function Incantly({
  incantly,
  target,
  framing,
  still,
  params,
  look,
  lookAmount,
  lookSize,
  lookInk,
  lookPaper,
  style,
  ...rest
}: IncantlyProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const opts: MountOptions = { target, framing, still, params, look, lookAmount, lookSize, lookInk, lookPaper };
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    mounted.current = mountLite(canvas, incantly, optsRef.current);
    return () => {
      mounted.current?.destroy();
      mounted.current = null;
    };
  }, [incantly]);

  useEffect(() => {
    mounted.current?.update(opts);
  }, [target, framing, still, params, look, lookAmount, lookSize, lookInk, lookPaper]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="A figure with two glowing eyes"
      style={{ display: "block", width: "100%", height: "100%", ...style }}
      {...rest}
    />
  );
}
