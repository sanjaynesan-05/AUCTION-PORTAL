import { useState } from 'react';
import { onTeamText, teamRgb } from '../../lib/teamColor';

interface TeamCrestProps {
  logo?: string | null;
  shortName: string;
  color?: string | null;
  /** Tailwind size classes */
  className?: string;
  /** Fallback drawn in ink with team-coloured text, for use on a team-coloured background */
  inverse?: boolean;
}

/** Team logo, or its short code on the team colour when the logo can't load (e.g. offline). */
export function TeamCrest({ logo, shortName, color, className = 'h-10 w-10', inverse = false }: TeamCrestProps) {
  const [failed, setFailed] = useState(false);
  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={shortName}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]`}
      />
    );
  }
  return (
    <span
      aria-label={shortName}
      className={`${className} display inline-flex shrink-0 items-center justify-center rounded-ctl text-[0.85em]`}
      style={inverse ? { background: '#07080B', color: `rgb(${teamRgb(color)})` } : { background: `rgb(${teamRgb(color)})`, color: onTeamText(color) }}
    >
      {shortName.slice(0, 4)}
    </span>
  );
}
