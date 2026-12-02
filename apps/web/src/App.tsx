import { useEffect, useMemo, useState } from "react";
import type { RunState } from "@terminal-buddy/ui";
import { demoRuns, useTickingRun, type Run } from "./demo";
import { readLink, useSelection, useTerminals, type Link, type TerminalView } from "./live";
import { TerminalStrip } from "./screens/TerminalStrip";
import { pushOnThisPhone, pushSupported, registerServiceWorker, subscribePush } from "./push";
import { CommandsSheet } from "./screens/CommandsSheet";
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
const link = readLink();
registerServiceWorker();

export function App() {
  const hash = useHash();
  if (hash.startsWith("#/board")) return <StyleBoard />;
  const demoParam = new URLSearchParams(window.location.search).get("state");
  if (link && !demoParam) return <Live link={link} />;
  if (import.meta.env.DEV || demoParam) return <DemoLive />;
  return <NotPaired />;
}

/** Live data from every `tb` on the laptop, over Wi-Fi or the encrypted relay. */
function Live({ link }: { link: Link }) {
  const links = useMemo(() => [link], [link]);
  const { conn, terminals, stop, start, send, clearNotice } = useTerminals(links);
  const [selectedId, select] = useSelection(terminals);
  const current = terminals.find((t) => t.id === selectedId) ?? null;
  const [sheet, setSheet] = useState(false);
  const [pushOn, setPushOn] = useState(pushOnThisPhone);

  const laptop = current?.laptop ?? terminals[0]?.laptop ?? "Your laptop";
  const commands = current?.commands ?? [];
  const run = current?.run ?? null;
  const connected = conn === "connected" && !!current;

  const waiting: Run = useMemo(
    () => ({
      ...demoRuns.idle,
      laptop,
      title:
        conn === "unreachable"
          ? "Can't reach your laptop"
          : conn === "laptop-offline"
            ? "Your laptop is offline"
            : connected
              ? "Ready when you are"
              : "Connecting to your laptop",
      command:
        conn === "unreachable"
          ? link.kind === "local"
            ? "Check the laptop is on the same Wi-Fi and tb is still running."
            : "Check your internet connection."
          : conn === "laptop-offline"
            ? "Run tb on your laptop. This screen updates by itself."
            : connected
              ? commands.length
                ? "Pick a saved command to start it on your laptop."
                : "Start a run on your laptop with tb run."
              : "",
      lines: [{ text: connected ? "No run yet." : "Not connected.", tone: "dim" }],
    }),
    [conn, connected, laptop, commands.length],
  );

  const shown = run ?? waiting;
  const canRerun = !!current && !!run?.commandId && commands.some((c) => c.id === run.commandId);
  const tid = current?.id ?? "";

  return (
    <>
      <LiveRun
        run={shown}
        demo={false}
        connection={connected ? "connected" : conn === "connected" ? "connecting" : conn}
        onStop={() => run && current?.run && stop(tid, currentRunId(current))}
        onRerun={canRerun ? () => start(tid, run!.commandId!) : undefined}
        onMenu={() => setSheet(true)}
        notice={current?.notice ?? null}
        onDismissNotice={() => clearNotice(tid)}
        starting={current?.starting ?? false}
        strip={<TerminalStrip terminals={terminals} selected={selectedId} onSelect={select} />}
      />
      <CommandsSheet
        open={sheet}
        onClose={() => setSheet(false)}
        commands={commands}
        terminalName={terminals.length > 1 ? current?.name : undefined}
        busy={shown.state === "running" || (current?.starting ?? false)}
        offline={!connected}
        onRun={(id) => start(tid, id)}
        notify={
          current?.push
            ? {
                available: pushSupported(),
                on: pushOn,
                onEnable: async () => {
                  const subscription = await subscribePush(current.push!.vapidKey);
                  send(tid, { type: "push-subscribe", subscription });
                  setPushOn(true);
                },
              }
            : null
        }
      />
    </>
  );
}

/** Opened without a link from the laptop. */
function NotPaired() {
  return (
    <LiveRun
      run={{
        ...demoRuns.idle,
        laptop: "No laptop",
        title: "Pair with your laptop",
        command: "On your laptop run: npx terminal-buddy-cli run \"npm run build\" and scan the QR code it shows.",
        lines: [{ text: "Not paired.", tone: "dim" }],
      }}
      demo={false}
      connection="unreachable"
    />
  );
}

const demoCommands = [
  { id: "android", name: "Android release build", run: "eas build --platform android" },
  { id: "test", name: "Tests", run: "npm test" },
];

/** Demo data with working buttons: ?state=failed etc. picks the starting state. */
function DemoLive() {
  const param = new URLSearchParams(window.location.search).get("state") as RunState | null;
  const [state, setState] = useState<RunState>(param && states.includes(param) ? param : "running");
  const [sheet, setSheet] = useState(false);
  const run = useTickingRun(demoRuns[state]);
  return (
    <>
      <LiveRun
        run={run}
        onStop={() => window.setTimeout(() => setState("stopped"), 500)}
        onRerun={() => setState("running")}
        onMenu={() => setSheet(true)}
      />
      <CommandsSheet
        open={sheet}
        onClose={() => setSheet(false)}
        commands={demoCommands}
        busy={state === "running"}
        onRun={() => setState("running")}
        notify={null}
      />
    </>
  );
}

/** The id of the run a terminal is showing (needed to stop exactly that run). */
function currentRunId(t: TerminalView): string {
  return t.runId ?? "";
}
