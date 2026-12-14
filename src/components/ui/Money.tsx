import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { moneyParts } from '../../lib/format';

interface MoneyProps {
  /** Amount in lakhs */
  lakhs: number | null | undefined;
  className?: string;
  /** Classes for the "Cr"/"L" unit */
  unitClassName?: string;
}

/** ₹ figure with a smaller unit, tabular so it never jitters. */
export function Money({ lakhs, className = '', unitClassName = 'ml-[0.18em] text-[0.62em] opacity-70' }: MoneyProps) {
  const { figure, unit } = moneyParts(lakhs);
  return (
    <span className={`num whitespace-nowrap ${className}`}>
      <span className="opacity-70 mr-[0.06em] text-[0.7em] align-[0.12em]">₹</span>
      {figure}
      <span className={unitClassName}>{unit}</span>
    </span>
  );
}

/** The live bid: each digit rolls when it changes. */
export function BidTicker({ lakhs, className = '', unitClassName = 'text-[0.32em] ml-[0.12em] tracking-normal opacity-80' }: MoneyProps) {
  const reduce = useReducedMotion();
  const { figure, unit } = moneyParts(lakhs);
  const chars = figure.split('');
  return (
    <span className={`num inline-flex items-baseline whitespace-nowrap ${className}`} aria-live="polite" aria-label={`Rupees ${figure} ${unit}`}>
      <span className="mr-[0.06em] self-start text-[0.42em] leading-[1.6] opacity-70">₹</span>
      <span className="inline-flex overflow-hidden">
        {chars.map((ch, i) => (
          // Key by position from the right so units stay put while higher digits roll
          <span key={chars.length - i} className="relative inline-block">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={ch}
                className="inline-block"
                initial={reduce ? false : { y: '-70%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                exit={reduce ? undefined : { y: '70%', opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              >
                {ch}
              </motion.span>
            </AnimatePresence>
          </span>
        ))}
      </span>
      <span className={unitClassName}>{unit}</span>
    </span>
  );
}
