interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = "h-5 w-7" }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 28 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="0" y="7" width="2.2" height="6" fill="#FF4800" />
      <rect x="4.2" y="3" width="2.2" height="14" fill="#FF4800" />
      <rect x="8.4" y="6" width="2.2" height="8" fill="#FF4800" />
      <rect x="12.6" y="0" width="2.2" height="20" fill="#FF4800" />
      <rect x="16.8" y="4" width="2.2" height="12" fill="#FF4800" />
      <rect x="21" y="6.5" width="2.2" height="7" fill="#FF4800" />
      <rect x="25.2" y="8.5" width="2.2" height="3" fill="#FF4800" />
    </svg>
  );
}
