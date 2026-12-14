import { useState } from 'react';
import { initials } from '../../lib/format';

interface PlayerPortraitProps {
  name: string;
  image?: string | null;
  /** Size, shape and border classes */
  className?: string;
  /** Classes for the initials when there is no photo */
  initialsClassName?: string;
}

/**
 * Player photo (cached locally under /players/), framed to keep the face in view.
 * With no photo, condensed initials on a dark plate lit by the --team colour.
 */
export function PlayerPortrait({ name, image, className = 'h-12 w-12 rounded-ctl', initialsClassName = 'text-lg' }: PlayerPortraitProps) {
  const [failed, setFailed] = useState(false);
  const usable = image && !failed && !image.includes('ui-avatars');

  return (
    <div className={`relative shrink-0 overflow-hidden bg-ink-800 ${className}`}>
      {usable ? (
        <img
          src={image}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-[50%_20%]"
        />
      ) : (
        <div
          aria-label={name}
          className="flex h-full w-full items-center justify-center"
          style={{ background: 'radial-gradient(120% 90% at 50% 110%, rgb(var(--team) / 0.35), transparent 70%), #151821' }}
        >
          <span className={`display text-white/80 ${initialsClassName}`}>{initials(name)}</span>
        </div>
      )}
    </div>
  );
}
