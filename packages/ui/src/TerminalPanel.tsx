import type { ReactNode } from "react";

export type LogTone = "plain" | "dim" | "ok" | "warn" | "err";
export type LogLine = { text: string; tone?: LogTone };

const toneClass: Record<LogTone, string> = {
  plain: "text-term-text",
  dim: "text-term-dim",
  ok: "text-term-ok",
  warn: "text-term-warn",
  err: "text-term-err",
};

/** Deep plum glass for terminal output. Text stays light and readable (SCOPE §6). */
export function TerminalPanel({
  label,
  action,
  lines,
  className = "",
}: {
  label?: string;
  action?: ReactNode;
  lines: LogLine[];
  className?: string;
}) {
  return (
    <section className={`tb-term rounded-[var(--radius-chip)] px-4 py-3.5 ${className}`} aria-label={label ?? "Terminal output"}>
      {(label || action) && (
        <div className="mb-1.5 flex items-center justify-between gap-3 text-[12.5px] text-term-dim">
          <span>{label}</span>
          {action}
        </div>
      )}
      <pre className="m-0 whitespace-pre-wrap break-words font-mono text-[12.5px] leading-[1.6]">
        {lines.map((l, i) => (
          <div key={i} className={toneClass[l.tone ?? "plain"]}>
            {l.text}
          </div>
        ))}
      </pre>
    </section>
  );
}
