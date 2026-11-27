import { useEffect, useState } from "react";
import type { RunState } from "@terminal-buddy/ui";
import { demoRuns, useTickingRun } from "./demo";
import { LiveRun } from "./screens/LiveRun";
import { StyleBoard } from "./StyleBoard";

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

const states: RunState[] = ["running", "passed", "failed", "idle"];

export function App() {
  const hash = useHash();
  if (hash.startsWith("#/board")) return <StyleBoard />;
  return <DemoLive />;
}

function DemoLive() {
  // Phase 0: the live screen shows demo data. ?state=failed etc. picks a state.
  const param = new URLSearchParams(window.location.search).get("state") as RunState | null;
  const state = param && states.includes(param) ? param : "running";
  const run = useTickingRun(demoRuns[state]);
  return <LiveRun run={run} />;
}
