import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconRerun = (p: IconProps) => (
  <Icon {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 5v6h-6" /></Icon>
);
export const IconStop = (p: IconProps) => (
  <Icon {...p}><rect x="6" y="6" width="12" height="12" rx="2.5" /></Icon>
);
export const IconLog = (p: IconProps) => (
  <Icon {...p}><path d="M5 6h14M5 12h14M5 18h9" /></Icon>
);
export const IconMenu = (p: IconProps) => (
  <Icon {...p}><path d="M4 7h16M4 12h16M4 17h10" /></Icon>
);
export const IconCopy = (p: IconProps) => (
  <Icon {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></Icon>
);
export const IconCheck = (p: IconProps) => (
  <Icon {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Icon>
);
export const IconCross = (p: IconProps) => (
  <Icon {...p}><path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" /></Icon>
);
export const IconPulse = (p: IconProps) => (
  <Icon {...p}><path d="M3 12h4l2.5-6 5 12L17 12h4" /></Icon>
);
export const IconPause = (p: IconProps) => (
  <Icon {...p}><path d="M9 6v12M15 6v12" /></Icon>
);
export const IconAlert = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7.5V13M12 16.5v.01" /></Icon>
);
export const IconLaptop = (p: IconProps) => (
  <Icon {...p}><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M2 19h20" /></Icon>
);
