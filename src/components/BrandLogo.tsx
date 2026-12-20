import React from "react";

interface BrandLogoProps {
  subtitle?: string;
  darkText?: boolean;
  size?: "sm" | "md";
}

export default function BrandLogo({
  subtitle,
  darkText = false,
  size = "md",
}: BrandLogoProps) {
  const iconBox = size === "sm" ? "w-8 h-8" : "w-9 h-9";
  const textSize = size === "sm" ? "text-sm" : "text-base";

  return (
    <div className="flex items-center space-x-2.5 select-none">
      <div
        className={`${iconBox} rounded-xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="w-5 h-5 text-white"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 2L4 6v6c0 5.25 3.4 9.74 8 11 4.6-1.26 8-5.75 8-11V6l-8-4z" />
          <path d="M8.5 12.5l2.2 2.2 4.8-4.8" />
        </svg>
      </div>
      <div className="leading-tight">
        <span
          className={`font-extrabold tracking-tight ${textSize} ${
            darkText ? "text-slate-900" : "text-white"
          }`}
        >
          Prep<span className="text-blue-500">Pulse</span>
        </span>
        {subtitle && (
          <p
            className={`text-[10px] font-medium ${
              darkText ? "text-slate-500" : "text-slate-400"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
