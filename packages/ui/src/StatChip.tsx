import { GlassPanel } from "./GlassPanel";

export function StatChip({ value, label }: { value: string; label: string }) {
  return (
    <GlassPanel radius="chip" className="min-w-0 px-3.5 py-3">
      <div className="tb-num truncate text-[20px] font-semibold leading-tight tracking-[-0.02em]">{value}</div>
      <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{label}</div>
    </GlassPanel>
  );
}
