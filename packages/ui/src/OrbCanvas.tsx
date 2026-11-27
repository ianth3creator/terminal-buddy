import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Color, type Group, type Mesh, type MeshPhysicalMaterial } from "three";
import { PixelTime } from "./PixelTime";
import { formatElapsed, stateColor, stateInk, type RunState } from "./types";

const WHITE = new Color("#ffffff");

type OrbProps = { state: RunState; seconds?: number; reduced: boolean; onReady?: () => void };

function Orb({ state, seconds, reduced, onReady }: OrbProps) {
  const announced = useRef(false);
  const group = useRef<Group>(null);
  const mesh = useRef<Mesh>(null);
  const mat = useRef<MeshPhysicalMaterial>(null);
  const target = useMemo(() => new Color(stateColor[state]), [state]);
  // Damped spring for the end-of-run settle (one soft bounce).
  const spring = useRef({ x: 1, v: 0 });
  const prev = useRef(state);

  useEffect(() => {
    const ended = prev.current === "running" && (state === "passed" || state === "failed");
    if (ended && !reduced) spring.current = { x: 0.86, v: 0 };
    prev.current = state;
  }, [state, reduced]);

  useFrame(({ clock, invalidate }, dt) => {
    const m = mesh.current;
    const g = group.current;
    const material = mat.current;
    if (!m || !g || !material) return;
    if (!announced.current) {
      announced.current = true;
      onReady?.();
    }
    const step = Math.min(dt, 1 / 30);

    material.color.lerp(target, reduced ? 1 : 1 - Math.exp(-step * 5));
    material.sheenColor.copy(material.color).lerp(WHITE, 0.6);
    // A little self-light in the state colour keeps the orb pastel instead of muddy.
    material.emissive.copy(material.color).multiplyScalar(0.2);

    const s = spring.current;
    s.v += ((1 - s.x) * 140 - s.v * 11) * step; // stiffness 140, damping 11: one visible bounce
    s.x += s.v * step;

    const breathe = state === "running" && !reduced ? Math.sin(clock.elapsedTime * 1.7) * 0.022 : 0;
    g.scale.setScalar(s.x + breathe); // orb and readout breathe and bounce together
    if (!reduced) m.rotation.y += step * (state === "running" ? 0.35 : 0.08);

    if (!reduced) return;
    if (Math.abs(s.x - 1) > 1e-3 || !material.color.equals(target)) invalidate();
  });

  const showTime = seconds !== undefined && state !== "idle";

  return (
    <group ref={group}>
      <mesh ref={mesh}>
        <sphereGeometry args={[1, 128, 128]} />
      <meshPhysicalMaterial
        ref={mat}
        color={stateColor[state]}
        roughness={0.32}
        metalness={0}
        clearcoat={1}
        clearcoatRoughness={0.18}
        sheen={0.7}
        sheenRoughness={0.4}
        iridescence={0.15}
        envMapIntensity={0.55}
        />
      </mesh>
      {/* The readout does not spin with the orb, so the time always faces you. */}
      <PixelTime
        text={formatElapsed(seconds ?? 0)}
        ink={stateInk[state]}
        mode={!showTime ? "hidden" : state === "running" ? "running" : "settled"}
        reduced={reduced}
      />
    </group>
  );
}

/**
 * Render at 2x the screen's pixel ratio (capped at 3) and let the browser scale down.
 * This supersampling smooths the sphere's outline even where the GPU skips MSAA on
 * transparent canvases. The canvas is small, so the cost stays low on phones.
 */
const SUPERSAMPLE_DPR = typeof window === "undefined" ? 2 : Math.min(3, Math.max(2, window.devicePixelRatio * 2));

export default function OrbCanvas({ state, seconds, reduced, onReady }: OrbProps) {
  return (
    <div className="relative h-full w-full" aria-hidden="true">
      <Canvas
        flat
        frameloop={reduced ? "demand" : "always"}
        dpr={SUPERSAMPLE_DPR}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        camera={{ position: [0, 0, 3.2], fov: 42 }}
        style={{ background: "transparent" }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[-2.5, 3, 4]} intensity={1.6} />
        <directionalLight position={[3, -2, 1]} intensity={0.35} color="#b8a6ff" />
        {/* Studio light built from shapes, so nothing is fetched from a CDN. */}
        <Environment resolution={256}>
          {/* Pale backdrop: the glossy rim reflects the pastel page instead of black, so the edge stays soft. */}
          <color attach="background" args={["#cfc4ee"]} />
          <Lightformer form="circle" intensity={2.2} position={[-2, 2.5, 3]} scale={2.2} />
          <Lightformer form="rect" intensity={0.9} color="#ffd9c7" position={[3, 0, 2]} scale={[2, 4, 1]} />
          <Lightformer form="rect" intensity={0.7} color="#cfe9ff" position={[0, -3, 1]} scale={[5, 1, 1]} />
        </Environment>
        <Orb state={state} seconds={seconds} reduced={reduced} onReady={onReady} />
      </Canvas>
    </div>
  );
}
