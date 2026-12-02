import { useEffect, useRef, useState } from "react";
import { Button, GlassPanel, IconCross, IconPulse, IconRerun } from "@terminal-buddy/ui";
import type { SavedCommand } from "@terminal-buddy/protocol";

/**
 * Bottom sheet with the laptop's saved commands. The phone can start only these;
 * the list comes from the laptop and there is no text field on purpose.
 */
export function CommandsSheet({
  open,
  onClose,
  commands,
  busy,
  onRun,
  notify,
  offline = false,
  terminalName,
}: {
  open: boolean;
  onClose: () => void;
  commands: SavedCommand[];
  busy: boolean;
  onRun: (id: string) => void;
  notify: { available: boolean; on: boolean; onEnable: () => Promise<void> } | null;
  /** Not connected to the laptop right now: nothing can be started. */
  offline?: boolean;
  /** Which tb terminal these commands belong to (its project folder). */
  terminalName?: string;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const [notifyState, setNotifyState] = useState<"idle" | "working" | "error">("idle");
  const [notifyError, setNotifyError] = useState("");

  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div
      className={`fixed inset-0 z-30 transition-[visibility] ${open ? "visible" : "invisible delay-300"}`}
      aria-hidden={!open}
    >
      <div
        className={`absolute inset-0 bg-[rgba(42,37,64,0.28)] transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Saved commands"
        className={`absolute inset-x-0 bottom-0 mx-auto w-full max-w-[430px] px-3 transition-transform duration-300 ease-[var(--ease-out-soft)] ${
          open ? "translate-y-0" : "translate-y-[105%]"
        }`}
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
      >
        <GlassPanel tone="strong" className="max-h-[78dvh] overflow-y-auto p-4" style={{ background: "rgba(255,255,255,0.86)" }}>
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#d9d4ea]" aria-hidden="true" />
          <div className="flex items-center justify-between">
            <h2 className="min-w-0 truncate text-[18px] font-semibold tracking-[-0.01em]">
              Saved commands{terminalName ? <span className="font-normal text-muted"> · {terminalName}</span> : null}
            </h2>
            <button
              ref={first}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-11 w-11 place-items-center rounded-[14px] text-muted hover:text-ink"
            >
              <IconCross />
            </button>
          </div>
          <p className="mt-0.5 text-[13.5px] leading-snug text-muted">
            Your phone can start only these, on your laptop. Keep <code className="font-mono text-ink">tb</code> running in the
            project folder there.
          </p>

          <ul className="mt-3 space-y-2">
            {commands.length === 0 && (
              <li className="rounded-[14px] bg-white/70 p-3.5 text-[14px] text-muted">
                No saved commands yet. On the laptop, run <code className="font-mono text-ink">tb init</code>.
              </li>
            )}
            {commands.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-[14px] bg-white/70 p-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{c.name}</div>
                  <div className="truncate font-mono text-[12.5px] text-muted">{c.run}</div>
                </div>
                <Button
                  variant="primary"
                  className="!h-11 !px-3.5 !text-[14.5px]"
                  icon={<IconRerun size={16} />}
                  disabled={busy || offline}
                  onClick={() => {
                    onRun(c.id);
                    onClose();
                  }}
                >
                  Run
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-[14px] border border-dashed border-[#cfc6ea] p-3 text-[13px] leading-snug text-muted">
            <span className="font-semibold text-ink">Add a command</span> on the laptop, in the project folder:
            <code className="mt-1.5 block overflow-x-auto whitespace-nowrap rounded-lg bg-white/80 px-2 py-1.5 font-mono text-[12.5px] text-ink">
              tb save build "npm run build"
            </code>
            It shows up here straight away. Commands can only be added on the laptop, so nobody can run anything new from a phone.
          </div>
          {offline ? (
            <p className="mt-2 text-[13px] text-muted">Not connected to your laptop right now. This reconnects by itself.</p>
          ) : (
            busy && <p className="mt-2 text-[13px] text-muted">A run is going. Stop it to start another.</p>
          )}

          {notify && (
            <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-white/70 p-3">
              <div className="grid h-9 w-9 flex-none place-items-center rounded-full bg-lavender text-ink" aria-hidden="true">
                <IconPulse size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold">Notify me on this phone</div>
                <div className="text-[12.5px] leading-snug text-muted">
                  {!notify.available
                    ? "Open Terminal Buddy from the pairing link (https) to turn this on."
                    : notify.on
                      ? "On. Your phone buzzes when a run passes or fails."
                      : notifyState === "error"
                        ? notifyError
                        : "Buzz when a run passes or fails, even with the app closed."}
                </div>
              </div>
              {notify.available && !notify.on && (
                <Button
                  variant="glass"
                  className="!h-11 !px-3.5 !text-[14.5px]"
                  disabled={notifyState === "working"}
                  onClick={async () => {
                    setNotifyState("working");
                    try {
                      await notify.onEnable();
                      setNotifyState("idle");
                    } catch (e) {
                      setNotifyError((e as Error).message || "Couldn't turn notifications on.");
                      setNotifyState("error");
                    }
                  }}
                >
                  {notifyState === "working" ? "…" : "Turn on"}
                </Button>
              )}
            </div>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}
