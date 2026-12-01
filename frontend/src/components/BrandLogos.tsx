import React, { useEffect, useState } from 'react';

interface MhubLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Logo officiel MisainaHUB (MHUB)
 * Géométrie architecturale hexagonale + nœud central "Hub"
 * Animation SVG au survol inspirée de auto.ikom.mg (stroke-dasharray draw)
 */
export const MhubLogo: React.FC<MhubLogoProps> = ({
  size = 34,
  showText = true,
  className = '',
}) => {
  return (
    <span className={`mh-logo-interactive inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer architectural frame */}
        <path
          d="M32 4L56 18V46L32 60L8 46V18L32 4Z"
          className="fill-[#fffcf1] dark:fill-[#1e1712] stroke-[#24180f] dark:stroke-[#f6f2e7]"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Animated stroke overlay on hover */}
        <path
          d="M32 4L56 18V46L32 60L8 46V18L32 4Z"
          className="mh-hover-stroke stroke-[#c2400c] dark:stroke-[#ef6c22]"
          strokeWidth="2.75"
          strokeLinejoin="round"
          pathLength={1000}
        />
        {/* Interlocking M + H structural pillars */}
        <path
          d="M17 44V22L32 34L47 22V44"
          className="stroke-[#24180f] dark:stroke-[#f6f2e7]"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Central hub crossbar */}
        <path
          d="M17 34H47"
          className="stroke-[#124c2a] dark:stroke-[#4da46b]"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Terracotta active hub node */}
        <circle
          cx="32"
          cy="34"
          r="5"
          className="mh-hover-node fill-[#c2400c] dark:fill-[#ef6c22] origin-center"
        />
      </svg>

      {showText && (
        <span className="font-display text-lg font-extrabold tracking-tight text-[#24180f] dark:text-[#f6f2e7] whitespace-nowrap shrink-0">
          Misaina<span className="text-[#c2400c] dark:text-[#ef6c22]">HUB</span>
        </span>
      )}
    </span>
  );
};

interface DevMisainaLogoProps {
  size?: number;
  className?: string;
}

/**
 * Logo officiel DevMisaina (DM) — Signature développeur
 * Monogramme géométrique D + M avec tracé animé au survol
 */
export const DevMisainaLogo: React.FC<DevMisainaLogoProps> = ({
  size = 30,
  className = '',
}) => {
  return (
    <span className={`mh-logo-interactive inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
          className="fill-[#24180f] dark:fill-[#f6f2e7]"
        />
        <rect
          x="4"
          y="4"
          width="56"
          height="56"
          rx="14"
          className="mh-hover-stroke stroke-[#c2400c] dark:stroke-[#ef6c22]"
          strokeWidth="3"
          pathLength={1000}
        />
        {/* Stylized D */}
        <path
          d="M16 20H24C30.5 20 34 24.5 34 32C34 39.5 30.5 44 24 44H16V20Z"
          className="stroke-[#fffcf1] dark:stroke-[#140e0a]"
          strokeWidth="3.6"
          strokeLinejoin="round"
        />
        {/* Stylized M */}
        <path
          d="M36 44V22L43 32L50 22V44"
          className="stroke-[#ef6c22] dark:stroke-[#c2400c]"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="inline-flex flex-col leading-none">
        <span className="font-display text-sm font-bold tracking-tight text-[#24180f] dark:text-[#f6f2e7] whitespace-nowrap">
          DevMisaina
        </span>
        <span className="font-mono text-[11px] text-[#706052] dark:text-[#ada393] whitespace-nowrap">
          DM Engineering
        </span>
      </span>
    </span>
  );
};

interface MhubIntroOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

/**
 * Séquence d'ouverture cinétique inspirée de auto.ikom.mg :
 * 1. Tracé SVG progressif (pathLength="1000", stroke-dashoffset -> 0)
 * 2. Révélation par couches (contour -> structure M -> nœud terracotta)
 * 3. Révélation lettre par lettre en 3D tilt + défloutage ("MisainaHUB")
 * 4. Barre de progression 2px + signature DevMisaina (DM) + bouton "Passer"
 */
export const MhubIntroOverlay: React.FC<MhubIntroOverlayProps> = ({ visible, onComplete }) => {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      setLeaving(false);
      return;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      const quickTimer = window.setTimeout(onComplete, 450);
      return () => window.clearTimeout(quickTimer);
    }

    const leaveTimer = window.setTimeout(() => setLeaving(true), 2550);
    const doneTimer = window.setTimeout(() => onComplete(), 2950);

    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible, onComplete]);

  if (!visible) return null;

  const brandChars = Array.from('MisainaHUB');

  const handleSkip = () => {
    setLeaving(true);
    window.setTimeout(onComplete, 260);
  };

  return (
    <div
      className={`mh-intro-overlay ${leaving ? 'is-leaving' : ''}`}
      role="status"
      aria-label="Ouverture de MisainaHUB"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3 -translate-y-2 px-6">
        {/* Multi-layered MHUB SVG Mark */}
        <div className="relative w-32 h-32 mb-1" aria-hidden="true">
          {/* Layer 1: Stroke-Draw Outline */}
          <svg
            viewBox="0 0 128 128"
            className="mh-intro-outline mh-intro-outline-fade absolute inset-0 w-full h-full text-[#c2400c] dark:text-[#ef6c22]"
          >
            <path
              d="M64 8L112 36V92L64 120L16 92V36L64 8Z"
              pathLength={1000}
            />
            <path
              d="M34 88V44L64 68L94 44V88"
              pathLength={1000}
            />
          </svg>

          {/* Layer 2: Base Hexagon Fill */}
          <svg
            viewBox="0 0 128 128"
            className="mh-intro-layer-base absolute inset-0 w-full h-full"
          >
            <path
              d="M64 8L112 36V92L64 120L16 92V36L64 8Z"
              className="fill-[#fffcf1] dark:fill-[#1e1712] stroke-[#24180f] dark:stroke-[#f6f2e7]"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </svg>

          {/* Layer 3: Structural M-Hub Core */}
          <svg
            viewBox="0 0 128 128"
            className="mh-intro-layer-core absolute inset-0 w-full h-full"
          >
            <path
              d="M34 88V44L64 68L94 44V88"
              fill="none"
              className="stroke-[#24180f] dark:stroke-[#f6f2e7]"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M34 68H94"
              fill="none"
              className="stroke-[#124c2a] dark:stroke-[#4da46b]"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </svg>

          {/* Layer 4: Terracotta Hub Focal Node + MHUB Badge */}
          <svg
            viewBox="0 0 128 128"
            className="mh-intro-layer-accent absolute inset-0 w-full h-full"
          >
            <circle
              cx="64"
              cy="68"
              r="10"
              className="fill-[#c2400c] dark:fill-[#ef6c22]"
            />
            <rect
              x="44"
              y="95"
              width="40"
              height="14"
              rx="4"
              className="fill-[#24180f] dark:fill-[#f6f2e7]"
            />
            <text
              x="64"
              y="105"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              className="fill-[#fffcf1] dark:fill-[#140e0a]"
            >
              MHUB
            </text>
          </svg>
        </div>

        {/* Letter-by-letter 3D Tilt & Blur Reveal */}
        <strong
          className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight inline-flex items-center"
          aria-label="MisainaHUB"
        >
          {brandChars.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              style={{ '--letter-order': idx } as React.CSSProperties}
              className={`mh-intro-letter ${
                idx >= 7 ? 'text-[#c2400c] dark:text-[#ef6c22]' : 'text-[#24180f] dark:text-[#f6f2e7]'
              }`}
            >
              {ch}
            </span>
          ))}
        </strong>

        {/* DevMisaina Signature Caption */}
        <div className="mh-intro-caption flex items-center gap-2 font-mono text-xs text-[#706052] dark:text-[#ada393]">
          <span>ERP Madagascar</span>
          <span aria-hidden="true">·</span>
          <span>Développé par DevMisaina (DM)</span>
        </div>

        {/* 2px Progress Line */}
        <div className="mh-intro-progress w-44 h-[2px] mt-3 bg-[#e9e2d4] dark:bg-white/10 overflow-hidden" aria-hidden="true">
          <span />
        </div>
      </div>

      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-7 right-8 px-3 py-2 text-xs font-semibold text-[#706052] dark:text-[#ada393] hover:text-[#c2400c] dark:hover:text-[#ef6c22] transition-colors cursor-pointer"
      >
        Passer l’intro
      </button>
    </div>
  );
};
