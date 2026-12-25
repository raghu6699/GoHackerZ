"use client";

import Link from "next/link";

interface LogoProps {
  variant?: "full" | "header" | "footer" | "mark";
  size?: "sm" | "md" | "lg";
  light?: boolean;
  className?: string;
  href?: string;
}

export function Logo({
  variant = "full",
  size = "md",
  light = false,
  className = "",
  href = "/",
}: LogoProps) {
  const isFooter = light || variant === "footer";
  const isMark = variant === "mark";

  // Height sizing: Footer locked, Header increased for maximum clarity
  const heights = {
    sm: isMark ? "h-8 w-8" : isFooter ? "h-16 sm:h-20" : "h-10 sm:h-12",
    md: isMark ? "h-10 w-10" : isFooter ? "h-16 sm:h-20" : "h-12 sm:h-16 md:h-[58px]",
    lg: isMark ? "h-12 w-12" : isFooter ? "h-20 sm:h-24" : "h-14 sm:h-20 md:h-[68px]",
  };

  const currentHeight = heights[size] || heights.md;

  const logoSrc = isFooter
    ? "/logo/footer-logo.png" // RepoRally footer logo lockup (LOCKED)
    : "/logo/mark-logo.png"; // RepoRally "R" mark

  const logoContent = (
    <div
      className={`inline-flex items-center transition-transform duration-200 hover:scale-[1.03] active:scale-95 select-none group ${className}`}
    >
      {isFooter || isMark ? (
        <img src={logoSrc} alt="RepoRally" className={`${currentHeight} w-auto object-contain rounded-lg`} />
      ) : (
        // Transparent header lockups, one per theme, so the logo never sits in a box.
        <>
          <img src="/logo/lockup-on-light.png" alt="RepoRally" className="bg-transparent h-8 md:h-9 w-auto dark:hidden" />
          <img src="/logo/lockup-on-dark.png" alt="RepoRally" className="bg-transparent h-8 md:h-9 w-auto hidden dark:block" />
        </>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="inline-block focus:outline-none">
        {logoContent}
      </Link>
    );
  }

  return logoContent;
}
