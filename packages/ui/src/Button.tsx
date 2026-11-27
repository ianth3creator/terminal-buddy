import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "glass" | "danger";
  icon?: ReactNode;
  block?: boolean;
};

const variants = {
  primary:
    "bg-ink text-white shadow-[0_12px_28px_rgba(30,27,46,0.24)] hover:bg-[#2c2842] disabled:bg-[#8e8aa3]",
  glass:
    "tb-glass text-ink hover:bg-white/75 disabled:text-muted",
  danger:
    "bg-failed-ink text-white shadow-[0_12px_28px_rgba(163,36,58,0.25)] hover:bg-[#8c1d31] disabled:bg-[#c98a95]",
};

export function Button({ variant = "primary", icon, block, className = "", children, type = "button", ...rest }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex h-[52px] min-w-[44px] select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-chip)] px-4 text-[16px] font-semibold tracking-[-0.01em] transition-[transform,background-color,box-shadow] duration-150 ease-[var(--ease-out-soft)] active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${block ? "flex-1" : ""} ${variants[variant]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
