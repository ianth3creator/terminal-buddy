import { formatElapsed, isFinished, stateColor, stateInk, stateLabel, type RunState } from "@terminal-buddy/ui";
import type { TerminalView } from "../live";

/**
 * The laptop's open tb terminals as small cards. Tap one to show it big; the choice sticks.
 * Shown only when two or more terminals are open.
 */
export function TerminalStrip({
  terminals,
  selected,
  onSelect,
}: {
  terminals: TerminalView[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  if (terminals.length < 2) return null;
  const running = terminals.filter((t) => t.run?.state === "running").length;
  return (
    <section className="mt-4" aria-label="Open terminals">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-[13.5px] font-semibold">
          Terminals <span className="font-normal text-muted">· {terminals.length} open{running ? `, ${running} running` : ""}</span>
        </h2>
      </div>
      <div role="tablist" aria-label="Choose a terminal" className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {terminals.map((t) => {
          const state: RunState = t.run?.state ?? "idle";
          const active = t.id === selected;
          const pct = state === "running" ? t.run?.progress ?? null : isFinished(state) ? 1 : 0;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(t.id)}
              className={`tb-glass min-w-[148px] max-w-[180px] flex-none snap-start rounded-[16px] px-3 pb-2.5 pt-2.5 text-left transition-[background-color,box-shadow,transform] duration-200 active:scale-[0.97] ${
                active ? "!bg-white/90 shadow-[0_0_0_2px_var(--color-ink),0_10px_30px_rgba(120,100,180,0.2)]" : ""
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 flex-none rounded-full"
                  style={{
                    background: `radial-gradient(circle at 35% 30%, #fff, ${stateColor[state]} 60%)`,
                    boxShadow: state === "running" ? `0 0 0 3px color-mix(in srgb, ${stateColor[state]} 30%, transparent)` : undefined,
                  }}
                />
                <span className="truncate text-[14px] font-semibold">{t.name}</span>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[12.5px]">
                <span className="font-medium" style={{ color: stateInk[state] }}>
                  {t.run ? stateLabel[state] : "Idle"}
                </span>
                {t.run && (
                  <>
                    <span className="text-muted">·</span>
                    <span className="tb-num text-ink">{formatElapsed(t.run.seconds)}</span>
                  </>
                )}
              </div>
              <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-white/80" aria-hidden="true">
                <div
                  className={`h-full rounded-full ${pct === null ? "tb-widget-indeterminate w-1/3" : ""}`}
                  style={{
                    background: stateColor[state],
                    width: pct === null ? undefined : `${Math.max(pct ? 4 : 0, pct * 100)}%`,
                    transition: "width 600ms var(--ease-out-soft)",
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
