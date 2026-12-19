"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { ChartProps } from "./TasteChart3D";

const RADIUS = 1.7;
const LAYER_GAP = 0.32;

const angle = (i: number, n: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
/** Point on the floor plane for axis i at value v (0..100). */
const at = (i: number, n: number, v: number, y = 0) =>
  new THREE.Vector3(Math.cos(angle(i, n)) * RADIUS * (v / 100), y, Math.sin(angle(i, n)) * RADIUS * (v / 100));

/**
 * Moves the genre labels (plain HTML laid over the canvas) to follow their corners as the chart spins.
 * Labels are kept inside the frame so none get cut off.
 */
function LabelTracker({ n, floor, labels }: { n: number; floor: RefObject<THREE.Group | null>; labels: RefObject<(HTMLDivElement | null)[]> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!floor.current) return;
    for (let i = 0; i < n; i++) {
      const el = labels.current[i];
      if (!el) continue;
      v.copy(at(i, n, 124));
      floor.current.localToWorld(v);
      v.project(camera);
      const halfW = el.offsetWidth / 2 + 6;
      const x = Math.min(size.width - halfW, Math.max(halfW, ((v.x + 1) / 2) * size.width));
      const y = Math.min(size.height - 16, Math.max(16, ((1 - v.y) / 2) * size.height));
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.style.opacity = "1";
    }
  });
  return null;
}

/** The hexagon rings and spokes on the floor. */
function Grid({ axes }: { axes: string[] }) {
  const n = axes.length;
  return (
    <group>
      {[25, 50, 75, 100].map((v) => (
        <Line
          key={v}
          points={[...axes.map((_, i) => at(i, n, v)), at(0, n, v)]}
          color="#8f8f8f"
          transparent
          opacity={v === 100 ? 0.35 : 0.12}
          lineWidth={1}
        />
      ))}
      {axes.map((g, i) => (
        <group key={g}>
          <Line points={[new THREE.Vector3(0, 0, 0), at(i, n, 100)]} color="#8f8f8f" transparent opacity={0.16} lineWidth={1} />
        </group>
      ))}
    </group>
  );
}

/** One person's taste: a glowing crystal slab plus light pillars at each corner. */
function Layer({ values, color, y, delay, solo }: { values: number[]; color: string; y: number; delay: number; solo: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const n = values.length;
  const start = useRef<number | null>(null);

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    values.forEach((v, i) => {
      const p = at(i, n, Math.max(v, 4));
      if (i === 0) shape.moveTo(p.x, p.z);
      else shape.lineTo(p.x, p.z);
    });
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    g.rotateX(Math.PI / 2);
    return g;
  }, [values, n]);

  const outline = useMemo(() => {
    const pts = values.map((v, i) => at(i, n, Math.max(v, 4), 0.02));
    return [...pts, pts[0]];
  }, [values, n]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const t = Math.min(1, Math.max(0, (clock.elapsedTime - start.current - delay) / 1.2));
    const ease = 1 - Math.pow(1 - t, 3);
    ref.current.scale.set(ease, 1, ease);
    // Each layer breathes slightly out of step with the others.
    ref.current.position.y = y * ease + Math.sin(clock.elapsedTime * 1.2 + delay * 4) * 0.03;
  });

  return (
    <group ref={ref} scale={[0, 1, 0]}>
      <mesh geometry={geometry}>
        <meshPhysicalMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.25}
          transparent
          opacity={solo ? 0.18 : 0.14}
          roughness={0.15}
          metalness={0.1}
          clearcoat={1}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <Line points={outline} color={color} lineWidth={1.6} />
      {values.map((v, i) => {
        const p = at(i, n, Math.max(v, 4));
        const h = solo ? 0.15 + (v / 100) * 0.9 : 0.05;
        return (
          <group key={i} position={[p.x, 0, p.z]}>
            {solo && (
              <Line points={[[0, 0, 0], [0, h, 0]]} color={color} transparent opacity={0.55} lineWidth={1} />
            )}
            <mesh position={[0, h, 0]}>
              <sphereGeometry args={[0.05, 20, 20]} />
              <meshBasicMaterial color={color} />
            </mesh>
            {/* Soft halo around each corner */}
            <mesh position={[0, h, 0]}>
              <sphereGeometry args={[0.12, 20, 20]} />
              <meshBasicMaterial color={color} transparent opacity={0.16} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Obsidian-style graph: each artist is a small node linked to the genre corner it belongs to.
 * Bigger nodes = artists you play more. Positions are seeded from the name so they don't jump around.
 */
function Constellation({ axes, artists }: { axes: string[]; artists: { name: string; genres: string[]; weight: number }[] }) {
  const ref = useRef<THREE.Group>(null);
  const n = axes.length;
  const nodes = useMemo(() => {
    const maxW = Math.max(...artists.map((a) => a.weight), 1e-9);
    return artists.flatMap((a) => {
      const gi = axes.findIndex((g) => a.genres.includes(g));
      if (gi < 0) return [];
      let h = 0;
      for (const c of a.name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const r1 = (h % 1000) / 1000, r2 = ((h >>> 10) % 1000) / 1000, r3 = ((h >>> 20) % 1000) / 1000;
      const spread = angle(gi, n) + (r1 - 0.5) * 0.9;
      const dist = RADIUS * (1.02 + r2 * 0.38);
      const pos = new THREE.Vector3(Math.cos(spread) * dist, 0.05 + r3 * 0.7, Math.sin(spread) * dist);
      return [{ name: a.name, pos, hub: at(gi, n, 100, 0.02), size: 0.022 + (a.weight / maxW) * 0.035, phase: r1 * 6 }];
    });
  }, [axes, artists, n]);

  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = Math.sin(clock.elapsedTime * 0.6) * 0.02;
  });

  return (
    <group ref={ref}>
      {nodes.map((nd) => (
        <group key={nd.name}>
          <Line points={[nd.hub, nd.pos]} color="#8f8f8f" transparent opacity={0.22} lineWidth={0.8} />
          <mesh position={nd.pos}>
            <sphereGeometry args={[nd.size, 14, 14]} />
            <meshBasicMaterial color="#cfcfcf" transparent opacity={0.85} />
          </mesh>
        </group>
      ))}
      {/* genre hubs */}
      {axes.map((g, i) => (
        <mesh key={g} position={at(i, n, 100, 0.02)}>
          <sphereGeometry args={[0.035, 14, 14]} />
          <meshBasicMaterial color="#8f8f8f" />
        </mesh>
      ))}
    </group>
  );
}

/** Rings that ripple outward from the center while tracking is live. */
function Pulse({ color }: { color: string }) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    rings.current.forEach((m, i) => {
      if (!m) return;
      const t = (clock.elapsedTime * 0.35 + i / 3) % 1;
      m.scale.setScalar(0.1 + t * RADIUS * 1.15);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.18;
    });
  });
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(m) => { rings.current[i] = m; }}>
          <ringGeometry args={[0.97, 1, 64]} />
          <meshBasicMaterial color={color} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function TasteChartScene({ axes, series, live = false, height = 440, artists }: ChartProps) {
  const solo = series.length === 1;
  const floor = useRef<THREE.Group>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const offset = ((series.length - 1) * LAYER_GAP) / 2;
  return (
    <div className="chart3d" style={{ height }}>
      <Canvas camera={{ position: [0, 3.3, 3.9], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.6} />
        <pointLight position={[3, 4, 2]} intensity={30} color="#a8b4ff" />
        <pointLight position={[-3, 2, -2]} intensity={20} color="#3ee6c4" />
        <group ref={floor} position={[0, solo ? -0.3 : -offset - 0.1, 0]}>
          <Grid axes={axes} />
          {live && <Pulse color={series[0]?.color ?? "#a78bfa"} />}
          {artists?.length ? <Constellation axes={axes} artists={artists} /> : null}
          {series.map((s, i) => (
            <Layer key={s.name} values={s.values} color={s.color} y={i * LAYER_GAP} delay={i * 0.18} solo={solo} />
          ))}
        </group>
        <LabelTracker n={axes.length} floor={floor} labels={labels} />
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate
          autoRotateSpeed={0.6}
          target={[0, 0, 0]}
          minPolarAngle={Math.PI / 6}
          maxPolarAngle={Math.PI / 2.2}
        />
      </Canvas>
      {axes.map((g, i) => (
        <div key={g} className="chart3d-label" ref={(el) => { labels.current[i] = el; }}>{g}</div>
      ))}
      <div className="chart3d-hint">Drag to spin</div>
    </div>
  );
}
