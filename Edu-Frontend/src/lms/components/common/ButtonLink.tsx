import { forwardRef } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { buttonClassNames, type Size, type Variant } from './Button';

interface ButtonLinkProps extends LinkProps {
  variant?: Variant;
  size?: Size;
}

/** A `react-router` `Link` styled exactly like `Button`, for CTAs that navigate rather than submit/act. */
export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(
  ({ className, variant = 'primary', size = 'md', ...props }, ref) => {
    return <Link ref={ref} className={buttonClassNames(variant, size, className)} {...props} />;
  },
);
ButtonLink.displayName = 'ButtonLink';
