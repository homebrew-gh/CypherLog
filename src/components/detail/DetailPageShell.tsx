import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { OfflineBanner } from '@/components/server/OfflineBanner';
import { ServerGate } from '@/components/server/ServerGate';
import { AppFooter } from '@/components/AppFooter';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useSafeBack } from '@/hooks/useSafeBack';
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
      <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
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
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border print:hidden">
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
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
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
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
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

interface DetailFieldProps {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  mono?: boolean;
}

export function DetailField({ icon, label, children, mono = false }: DetailFieldProps) {
  return (
    <div className="flex items-start gap-3">
      <div className="text-muted-foreground shrink-0 mt-0.5">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <div className={cn('break-words', mono && 'font-mono text-sm')}>{children}</div>
      </div>
    </div>
  );
}
