import { useState } from "react";

/** Bundled default logo (static file): always available even when the
 *  database-backed /api/brand/logo endpoint is down. */
const DEFAULT_LOGO = "/logo.jpg";

function logoSrc(logo: string | null | undefined): string {
  return logo || DEFAULT_LOGO;
}

const BRAND_LOGO_SIZE = {
  sm: "h-9 max-w-[6.75rem] p-0.5 sm:max-w-[8rem] sm:p-1",
  md: "h-10 max-w-[10rem] p-1",
  lg: "h-16 max-w-[13rem] p-1.5",
} as const;

type BrandLogoSize = keyof typeof BRAND_LOGO_SIZE;

/** Light frame so dark and light logos stay visible; width follows the image, never stretches. */
const FRAME = "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-card";

export function BrandLogo({
  logo,
  name,
  size = "md",
  className = "",
}: {
  logo?: string | null;
  name?: string;
  size?: BrandLogoSize;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = failed ? DEFAULT_LOGO : logoSrc(logo);
  return (
    <span className={`${FRAME} ${BRAND_LOGO_SIZE[size]} ${className}`}>
      <img src={src} alt={name ? `Logo ${name}` : ""} onError={() => { if (src !== DEFAULT_LOGO) setFailed(true); }} className="h-full w-auto max-h-full max-w-full object-contain object-center" />
    </span>
  );
}
