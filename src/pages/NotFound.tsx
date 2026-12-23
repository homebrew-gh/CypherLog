import { useSeoMeta } from '@unhead/react';
import { Link, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { AppFooter } from '@/components/AppFooter';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { logger } from '@/lib/logger';

const NotFound = () => {
  const location = useLocation();

  useSeoMeta({
    title: '404 - Page Not Found - Cypher Log',
    description: 'The page you are looking for could not be found. Return to Cypher Log.',
  });

  useEffect(() => {
    logger.error('404 Error: User attempted to access non-existent route:', location.pathname);
  }, [location.pathname]);

  return (
    <div
      className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg"
      style={{ paddingTop: 'var(--safe-area-top)' }}
    >
      <main className="flex-1 flex items-center justify-center p-4">
        <Card className="max-w-md w-full bg-card border-border shadow-lg">
          <CardContent className="py-12 text-center space-y-4">
            <h1 className="text-4xl font-bold text-foreground">404</h1>
            <p className="text-lg text-muted-foreground">Oops! Page not found.</p>
            <Button asChild>
              <Link to="/">Return to Home</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
      <AppFooter />
    </div>
  );
};

export default NotFound;
