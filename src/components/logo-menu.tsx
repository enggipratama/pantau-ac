/** Served by /api/brand/logo: the uploaded logo, or the bundled default. */
const DEFAULT_LOGO = "/api/brand/logo";

function logoSrc(logo: string | null | undefined): string {
  return logo || DEFAULT_LOGO;
}

export function LogoMark({ logo, className = "" }: { logo?: string | null; className?: string }) {
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-steel-ink sm:h-10 sm:w-10 ${className}`}>
      <img src={logoSrc(logo)} alt="" className="h-full w-full object-contain" />
    </span>
  );
}
