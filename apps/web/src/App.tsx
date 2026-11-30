import { useEffect, useState } from "react";
import type { RunState } from "@terminal-buddy/ui";
import { demoRuns, useTickingRun, type Run } from "./demo";
import { readToken, useAgentRun } from "./live";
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

const states: RunState[] = ["running", "passed", "failed", "stopped", "idle"];
const token = readToken();

export function App() {
  const hash = useHash();
  if (hash.startsWith("#/board")) return <StyleBoard />;
  const demoParam = new URLSearchParams(window.location.search).get("state");
  if (token && !demoParam) return <Live token={token} />;
  if (import.meta.env.DEV || demoParam) return <DemoLive />;
  return <NotPaired />;
}

/** Live data from `tb run` on the laptop. */
function Live({ token }: { token: string }) {
  const { conn, run, laptop, stop } = useAgentRun(token);
  const waiting: Run = {
    ...demoRuns.idle,
    laptop,
    title: conn === "unreachable" ? "Can't reach your laptop" : "Connecting to your laptop",
    command: conn === "unreachable" ? "Check the laptop is on the same Wi-Fi and tb is still running" : "",
  };
  return <LiveRun run={run ?? waiting} demo={false} connection={conn} onStop={stop} canRerun={false} />;
}

/** Opened without a link from the laptop. */
function NotPaired() {
  return (
    <LiveRun
      run={{
        ...demoRuns.idle,
        laptop: "No laptop",
        title: "Scan the QR code on your laptop",
        command: 'Run tb run "npm run build" on your laptop, then scan the code it shows.',
        lines: [{ text: "Not connected.", tone: "dim" }],
      }}
      demo={false}
      connection="unreachable"
      canRerun={false}
    />
  );
}

function DemoLive() {
  // Demo data: ?state=failed etc. picks a state.
  const param = new URLSearchParams(window.location.search).get("state") as RunState | null;
  const state = param && states.includes(param) ? param : "running";
  const run = useTickingRun(demoRuns[state]);
  return <LiveRun run={run} />;
}
