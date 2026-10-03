import type { SVGProps } from "react";

// Minimal inline icons (24×24, currentColor) to avoid an icon library.
type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden {...props}>
      {children}
    </svg>
  );
}

export const PlayIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
  </Icon>
);
export const PauseIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </Icon>
);
export const NextIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 6.2v11.6a.8.8 0 0 0 1.24.67L15 12.67a.8.8 0 0 0 0-1.34L6.24 5.53A.8.8 0 0 0 5 6.2Z" />
    <rect x="16" y="5" width="3" height="14" rx="1" />
  </Icon>
);
export const PreviousIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 6.2v11.6a.8.8 0 0 1-1.24.67L9 12.67a.8.8 0 0 1 0-1.34l8.76-5.8A.8.8 0 0 1 19 6.2Z" />
    <rect x="5" y="5" width="3" height="14" rx="1" />
  </Icon>
);
export const QueueIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6h12v2H4zm0 5h12v2H4zm0 5h8v2H4zm13-1v-5l4 3z" />
  </Icon>
);
export const PlusIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />
  </Icon>
);
export const PlayNextIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6h10v2H4zm0 5h10v2H4zm0 5h6v2H4zm12-5V8h2v3h3v2h-3v3h-2v-3h-3v-2z" />
  </Icon>
);
export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z" />
  </Icon>
);
export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10.5 4a6.5 6.5 0 0 1 5.18 10.43l4.45 4.44-1.42 1.42-4.44-4.45A6.5 6.5 0 1 1 10.5 4Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" />
  </Icon>
);
export const VolumeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zm12.5 3a4.5 4.5 0 0 0-2-3.74v7.48a4.5 4.5 0 0 0 2-3.74Z" />
  </Icon>
);
export const MuteIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 9h4l5-4v14l-5-4H4zm11.3.7 1.4-1.4 2.3 2.29 2.3-2.3 1.4 1.42L20.42 12l2.3 2.3-1.42 1.4-2.3-2.29-2.3 2.3-1.4-1.42L17.6 12z" />
  </Icon>
);
export const NoteIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 17.5V6.6l10-2.1v10.9a2.5 2.5 0 1 1-2-2.45V7l-6 1.27v9.23a2.5 2.5 0 1 1-2-2.45Z" />
  </Icon>
);
