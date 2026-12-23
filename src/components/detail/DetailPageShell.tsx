import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Copy, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OfflineBanner } from '@/components/server/OfflineBanner';
import { ServerGate } from '@/components/server/ServerGate';
import { AppFooter } from '@/components/AppFooter';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useSafeBack } from '@/hooks/useSafeBack';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

interface DetailPageGateProps {
  children: ReactNode;
}

/**
 * Ensures the user has a connected server session and active household before
 * rendering detail content, preventing 404 flashes during refresh/deep-links.
 */
export function DetailPageGate({ children }: DetailPageGateProps) {
  const session = useServerSession();
  const ready = session.status === 'signed-in' && !!session.household;

  if (!ready) {
    return (
      <div
        className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg"
        style={{ paddingTop: 'var(--safe-area-top)' }}
      >
        <main className="flex-1 container mx-auto px-3 sm:px-4 py-5 sm:py-8">
          <ServerGate>{null}</ServerGate>
        </main>
        <AppFooter compact />
      </div>
    );
  }

  return <>{children}</>;
}

interface DetailPageShellProps {
  backTo: string;
  backLabel?: string;
  icon: ReactNode;
  title: string;
  subtitle?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

export function DetailPageShell({
  backTo,
  backLabel = 'Back',
  icon,
  title,
  subtitle,
  badges,
  actions,
  maxWidthClass = 'max-w-5xl',
  children,
}: DetailPageShellProps) {
  const handleBack = useSafeBack(backTo);

  return (
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg print:bg-none print:bg-white">
      <header
        className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border print:hidden"
        style={{ paddingTop: 'var(--safe-area-top)' }}
      >
        <div className={cn('container mx-auto px-3 sm:px-4 py-3 sm:py-4', maxWidthClass)}>
          <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleBack}
              aria-label={backLabel}
              className="shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="shrink-0">{icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">
                      {title}
                    </h1>
                    {badges}
                  </div>
                  {subtitle && (
                    <div className="text-sm text-muted-foreground mt-0.5 truncate">
                      {subtitle}
                    </div>
                  )}
                </div>
              </div>
            </div>
            {actions && (
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {actions}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className={cn('flex-1 container mx-auto px-3 sm:px-4 py-5 sm:py-8 space-y-6 print:p-0 print:max-w-none', maxWidthClass)}>
        <OfflineBanner />
        {children}
      </main>
      <AppFooter compact />
    </div>
  );
}

export function DetailLoadingSkeleton({ maxWidthClass = 'max-w-5xl' }: { maxWidthClass?: string }) {
  return (
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
      <header
        className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border"
        style={{ paddingTop: 'var(--safe-area-top)' }}
      >
        <div className={cn('container mx-auto px-3 sm:px-4 py-3 sm:py-4', maxWidthClass)}>
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <Skeleton className="h-10 w-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        </div>
      </header>
      <main className={cn('flex-1 container mx-auto px-3 sm:px-4 py-5 sm:py-8 space-y-6', maxWidthClass)}>
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </CardContent>
          </Card>
        ))}
      </main>
      <AppFooter compact />
    </div>
  );
}

interface DetailNotFoundProps {
  entityName: string;
  backTo: string;
  backLabel: string;
}

export function DetailNotFound({ entityName, backTo, backLabel }: DetailNotFoundProps) {
  return (
    <div
      className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg"
      style={{ paddingTop: 'var(--safe-area-top)' }}
    >
      <div className="flex-1 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-border shadow-lg">
          <CardContent className="py-12 text-center space-y-4">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-muted">
              <SearchX className="h-7 w-7 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-foreground">{entityName} not found</h1>
              <p className="text-sm text-muted-foreground">
                This {entityName.toLowerCase()} may have been deleted or the link is out of date.
              </p>
            </div>
            <Button asChild>
              <Link to={backTo}>{backLabel}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
      <AppFooter compact />
    </div>
  );
}

interface CopyValueButtonProps {
  value: string;
  label: string;
  className?: string;
  variant?: 'ghost' | 'outline';
}

export function CopyValueButton({
  value,
  label,
  className,
  variant = 'ghost',
}: CopyValueButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast({ title: 'Copied', description: `${label} copied to clipboard.` });
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: `Could not copy ${label.toLowerCase()}.`,
        variant: 'destructive',
      });
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="icon"
      className={cn('h-7 w-7 shrink-0', className)}
      aria-label={`Copy ${label.toLowerCase()}`}
      title={`Copy ${label.toLowerCase()}`}
      onClick={(e) => void handleCopy(e)}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
    </Button>
  );
}

interface DetailFieldProps {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  mono?: boolean;
  copyValue?: string;
  copyLabel?: string;
}

export function DetailField({
  icon,
  label,
  children,
  mono = false,
  copyValue,
  copyLabel,
}: DetailFieldProps) {
  return (
    <div className="flex items-start gap-3">
      <div className="text-muted-foreground shrink-0 mt-0.5">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        {copyValue ? (
          <div className="flex items-start justify-between gap-2">
            <div className={cn('min-w-0 flex-1 break-words', mono && 'font-mono text-sm break-all')}>
              {children}
            </div>
            <CopyValueButton value={copyValue} label={copyLabel ?? label} />
          </div>
        ) : (
          <div className={cn('break-words', mono && 'font-mono text-sm break-all')}>{children}</div>
        )}
      </div>
    </div>
  );
}
