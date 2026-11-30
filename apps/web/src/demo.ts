import { useEffect, useState } from "react";
import type { LogLine, RunState } from "@terminal-buddy/ui";

/** Demo data only. Phase 1 replaces this with the agent's live stream. */
export type Run = {
  title: string;
  command: string;
  /** Saved command this run came from: lets the phone offer Re-run. */
  commandId?: string;
  laptop: string;
  state: RunState;
  seconds: number;
  /** 0..1 when the tool reports progress, otherwise null. */
  progress: number | null;
  step?: { index: number; total: number; name: string };
  etaSeconds?: number;
  exitCode?: number;
  warnings?: number;
  lines: LogLine[];
  /** Total lines in the run when `lines` holds only the newest ones. */
  totalLines?: number;
  explanation?: { title: string; body: string; fix: string; fixCommand?: string; source: string };
};

const base = {
  title: "Android release build",
  command: "eas build --platform android",
  laptop: "My laptop",
};

const runningLines: LogLine[] = [
  { text: "› Task :app:mergeReleaseResources", tone: "dim" },
  { text: "✓ Resources merged", tone: "ok" },
  { text: "› Task :app:compileReleaseKotlin", tone: "dim" },
  { text: "w: Parameter 'ctx' is never used", tone: "warn" },
  { text: "› Task :app:bundleReleaseJsAndAssets", tone: "dim" },
  { text: "Bundled 1,842 modules in 41.2s" },
];

const failedLines: LogLine[] = [
  ...runningLines,
  { text: "› Task :app:checkReleaseDuplicateClasses", tone: "dim" },
  { text: "FAILURE: Build failed with an exception.", tone: "err" },
  { text: "* What went wrong:", tone: "err" },
  { text: "Execution failed for task ':app:checkReleaseDuplicateClasses'." },
  {
    text: "Duplicate class com.google.android.gms.internal.common.zzf found in modules play-services-basement-18.1.0 and play-services-base-17.6.0",
  },
  { text: "BUILD FAILED in 18m 2s", tone: "dim" },
];

const passedLines: LogLine[] = [
  ...runningLines,
  { text: "› Task :app:packageRelease", tone: "dim" },
  { text: "› Task :app:assembleRelease", tone: "dim" },
  { text: "BUILD SUCCESSFUL in 16m 40s", tone: "ok" },
  { text: "✔ Build finished. Artifact: app-release.aab (38.4 MB)", tone: "ok" },
];

export const demoRuns: Record<RunState, Run> = {
  running: {
    ...base,
    state: "running",
    seconds: 768,
    progress: 0.64,
    step: { index: 3, total: 5, name: "Bundling" },
    etaSeconds: 420,
    lines: runningLines,
  },
  failed: {
    ...base,
    state: "failed",
    seconds: 1082,
    progress: null,
    exitCode: 1,
    lines: failedLines,
    explanation: {
      title: "Two versions of Google Play Services",
      body: "Two libraries pull in different versions of Google Play Services, so Gradle finds the same class twice and stops.",
      fix: "Let Expo pick matching versions, then re-run:",
      fixCommand: "npx expo install --fix",
      source: "Built-in rule · Gradle duplicate class",
    },
  },
  passed: {
    ...base,
    state: "passed",
    seconds: 1000,
    progress: 1,
    exitCode: 0,
    warnings: 1,
    lines: passedLines,
  },
  stopped: {
    ...base,
    state: "stopped",
    seconds: 312,
    progress: null,
    lines: [...runningLines, { text: "^C", tone: "dim" }, { text: "Stopped from your phone.", tone: "dim" }],
  },
  idle: {
    ...base,
    title: "No run yet",
    command: "Start one on your laptop with tb run",
    state: "idle",
    seconds: 0,
    progress: null,
    lines: [{ text: "Waiting for the laptop to start a run…", tone: "dim" }],
  },
};

/** Demo only: while a run is "running", count its elapsed time up once a second. */
export function useTickingRun(run: Run): Run {
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    setExtra(0);
    if (run.state !== "running") return;
    const id = window.setInterval(() => setExtra((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [run]);
  return extra === 0 ? run : { ...run, seconds: run.seconds + extra };
}
