/** Served by /api/brand/logo: the uploaded logo, or the bundled default. */
const DEFAULT_LOGO = "/api/brand/logo";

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
const FRAME = "inline-flex min-w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-card";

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
  return (
    <span className={`${FRAME} ${BRAND_LOGO_SIZE[size]} ${className}`}>
      <img src={logoSrc(logo)} alt={name ? `Logo ${name}` : ""} className="h-full w-auto min-w-7 max-h-full max-w-full object-contain object-center" />
    </span>
  );
}
