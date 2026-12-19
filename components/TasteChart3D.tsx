"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import RadarChart, { type RadarSeries } from "./RadarChart";

export interface ChartProps {
  axes: string[];
  series: RadarSeries[];
  /** Show the "listening now" ripple. */
  live?: boolean;
  height?: number;
  /** Optional artists drawn as small linked nodes around their genre, like a graph view. */
  artists?: { name: string; genres: string[]; weight: number }[];
}

const Scene = dynamic(() => import("./TasteChartScene"), { ssr: false });

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** 3D taste chart, falling back to the flat chart on devices without 3D graphics. */
export default function TasteChart3D(props: ChartProps) {
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => setWebgl(hasWebGL()), []);

  if (props.axes.length < 3) return <RadarChart axes={props.axes} series={props.series} />;
  if (webgl === false) return <RadarChart axes={props.axes} series={props.series} />;
  if (webgl === null) return <div className="chart3d" style={{ height: props.height ?? 440 }} />;
  return <Scene {...props} />;
}
