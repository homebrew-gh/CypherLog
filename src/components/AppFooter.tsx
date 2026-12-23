import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { APP_VERSION } from '@/lib/appVersion';
import { cn } from '@/lib/utils';

interface AppFooterProps {
  compact?: boolean;
  className?: string;
  safeAreaBottom?: boolean;
}

const FOOTER_LINKS = [
  { to: '/faq', label: 'FAQ' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Use' },
  { to: '/license', label: 'MIT License' },
] as const;

export function AppFooter({ compact = false, className, safeAreaBottom = true }: AppFooterProps) {
  const { pathname } = useLocation();
  const links = [
    ...FOOTER_LINKS.filter((link) => link.to !== pathname),
    ...(pathname !== '/' ? [{ to: '/', label: 'Back to Cypher Log' }] : []),
  ];

  return (
    <footer
      className={cn(
        'text-center text-sm text-muted-foreground print:hidden',
        compact ? 'py-3.5 lg:py-5' : 'py-5 lg:py-8',
        className,
      )}
      style={
        safeAreaBottom
          ? {
              paddingBottom: compact
                ? 'calc(0.875rem + var(--safe-area-bottom))'
                : 'calc(1.25rem + var(--safe-area-bottom))',
            }
          : undefined
      }
    >
      <p className="hidden lg:flex items-center justify-center gap-3 flex-wrap mb-2">
        {links.map((link, index) => (
          <Fragment key={link.to}>
            {index > 0 && <span className="text-border">•</span>}
            <Link to={link.to} className="hover:text-primary transition-colors">
              {link.label}
            </Link>
          </Fragment>
        ))}
      </p>
      <p className="text-xs text-muted-foreground/80">Cypher Log v{APP_VERSION}</p>
    </footer>
  );
}
