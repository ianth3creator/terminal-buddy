import type { HTMLAttributes } from "react";

type Props = HTMLAttributes<HTMLDivElement> & {
  /** "glass" = frosted white; "strong" = more opaque for text-heavy content. */
  tone?: "glass" | "strong";
  radius?: "chip" | "panel";
};

export function GlassPanel({ tone = "glass", radius = "panel", className = "", style, ...rest }: Props) {
  return (
    <div
      className={`tb-glass ${radius === "chip" ? "rounded-[var(--radius-chip)]" : "rounded-[var(--radius-panel)]"} ${className}`}
      style={tone === "strong" ? { background: "var(--glass-fill-strong)", ...style } : style}
      {...rest}
    />
  );
}
