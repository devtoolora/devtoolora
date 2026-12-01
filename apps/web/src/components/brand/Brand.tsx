import type React from 'react';
import { Link } from 'react-router';
import styles from './Brand.module.scss';

type BrandMarkSize = 'lg' | 'md' | 'sm';

export interface BrandMarkProps {
  size?: BrandMarkSize;
}

const brandMarkSizeClasses: Record<BrandMarkSize, string | undefined> = {
  lg: styles.sizeLg,
  md: styles.sizeMd,
  sm: styles.sizeSm,
};

export function Brand(): React.JSX.Element {
  return (
    <Link className={styles.brand} to="/">
      <BrandMark />
      <span>
        <strong>Dev Toolora</strong>
        <small>Local dev tools</small>
      </span>
    </Link>
  );
}

export function BrandMark({ size = 'lg' }: BrandMarkProps): React.JSX.Element {
  return (
    <span className={`${styles.brandMark} ${brandMarkSizeClasses[size]}`}>
      {/* Inline, so the logo is in the first paint and its colors follow the theme. */}
      <svg aria-hidden="true" className={styles.brandLogo} focusable="false" viewBox="0 0 64 64">
        <rect height="16" rx="3.5" width="16" x="4" y="4" />
        <rect height="16" rx="3.5" width="16" x="24" y="4" />
        <rect className={styles.brandLogoAccent} height="16" rx="3.5" width="16" x="44" y="4" />
        <rect height="16" rx="3.5" width="16" x="24" y="24" />
        <rect height="16" rx="3.5" width="16" x="24" y="44" />
      </svg>
    </span>
  );
}
