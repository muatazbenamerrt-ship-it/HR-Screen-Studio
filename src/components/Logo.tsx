import React from "react";

interface LogoProps {
  className?: string;
  size?: number; // width and height of the icon
  showText?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ className = "", size = 48, showText = false }) => {
  return (
    <div className={`flex items-center gap-3 ${className}`} dir="rtl">
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        {/* Document Outline with Rounded Corners */}
        <path
          d="M32 10C32 7.79086 33.7909 6 36 6H66L82 22V82C82 84.2091 80.2091 86 78 86H36C33.7909 86 32 84.2091 32 82V10Z"
          stroke="#0f2b5c"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        
        {/* Folded Corner */}
        <path
          d="M66 6V22H82"
          stroke="#0f2b5c"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* 3 Horizontal Text Lines inside the document */}
        <line x1="42" y1="52" x2="62" y2="52" stroke="#0f2b5c" strokeWidth="3" strokeLinecap="round" />
        <line x1="42" y1="62" x2="72" y2="62" stroke="#0f2b5c" strokeWidth="3" strokeLinecap="round" />
        <line x1="42" y1="72" x2="62" y2="72" stroke="#0f2b5c" strokeWidth="3" strokeLinecap="round" />

        {/* The Stylized Brain (Overlapping the left border slightly) */}
        {/* Left Hemisphere */}
        <path
          d="M48 24C41 24 35 28 35 34C35 36.5 36.5 38.5 38.5 39.5C36 42 37.5 47 42 47C43 47 44 46.5 44.5 46C45.5 49 48 49 50 49"
          stroke="#4292e6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Right Hemisphere */}
        <path
          d="M52 24C59 24 65 28 65 34C65 36.5 63.5 38.5 61.5 39.5C64 42 62.5 47 58 47C57 47 56 46.5 55.5 46C54.5 49 52 49 50 49"
          stroke="#4292e6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Brain Stem */}
        <path
          d="M50 47V53"
          stroke="#4292e6"
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        {/* Circuit Nodes & Connections */}
        <circle cx="43" cy="28" r="2" fill="#4292e6" />
        <circle cx="57" cy="28" r="2" fill="#4292e6" />
        <circle cx="39" cy="34" r="2" fill="#4292e6" />
        <circle cx="61" cy="34" r="2" fill="#4292e6" />
        <circle cx="46" cy="42" r="2" fill="#4292e6" />
        <circle cx="54" cy="42" r="2" fill="#4292e6" />

        {/* Internal Circuit Lines */}
        <path d="M43 28V33" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M57 28V33" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M39 34H44" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M61 34H56" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M46 42L50 38" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M54 42L50 38" stroke="#4292e6" strokeWidth="1.2" />
        <path d="M50 38V34" stroke="#4292e6" strokeWidth="1.2" />
      </svg>
      {showText && (
        <div className="flex flex-col text-right">
          <div className="flex items-center gap-1">
            <span className="font-extrabold text-white text-base md:text-lg block tracking-tight">CV Screener</span>
          </div>
          <span className="text-[10px] text-slate-400 block leading-tight">AI-Powered Hiring Solution</span>
        </div>
      )}
    </div>
  );
};
