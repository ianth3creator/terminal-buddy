import { Suspense, lazy, useEffect, useState } from "react";
import { stateColor, type RunState } from "./types";

const OrbCanvas = lazy(() => import("./OrbCanvas"));

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** CSS stand-in: shown while the 3D chunk loads and where WebGL is missing. */
export function CssOrb({ state }: { state: RunState }) {
  const c = stateColor[state];
  return (
    <div
      aria-hidden="true"
      className="h-full w-full rounded-full transition-[background,box-shadow] duration-500"
      style={{
        background: `radial-gradient(circle at 34% 28%, #fff 0%, color-mix(in srgb, ${c} 55%, #fff) 28%, ${c} 62%, color-mix(in srgb, ${c} 78%, #3a2a10) 100%)`,
        boxShadow: `0 26px 44px color-mix(in srgb, ${c} 38%, transparent), inset -12px -16px 28px rgba(60,30,10,0.18), inset 10px 12px 22px rgba(255,255,255,0.55)`,
      }}
    />
  );
}

/**
 * Soft 3D status orb (React Three Fiber). Breathes while running, settles with one bounce when the run ends.
 * Pass `seconds` to show the elapsed time as a pixelated LED readout on the orb.
 */
export function StatusOrb({ state, seconds }: { state: RunState; seconds?: number }) {
  const reduced = usePrefersReducedMotion();
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  if (!webgl) return <CssOrb state={state} />;
  // The CSS orb stays underneath until the 3D orb has drawn, so there is never a blank dial.
  return (
    <div className="relative h-full w-full">
      <div className="absolute inset-[9%] transition-opacity duration-300" style={{ opacity: ready ? 0 : 1 }}>
        <CssOrb state={state} />
      </div>
      <Suspense fallback={null}>
        <div className="absolute inset-0">
          <OrbCanvas state={state} seconds={seconds} reduced={reduced} onReady={() => setReady(true)} />
        </div>
      </Suspense>
    </div>
  );
}
