import { useState, useCallback, useEffect } from 'react';
import { AlertCircle, RefreshCw, FileText, Eye } from 'lucide-react';
import { useMediaUrl } from '@/hooks/useMediaUrl';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FileViewer } from '@/components/FileViewer';

interface MediaImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  /** The file URL or upload reference */
  src: string;
  /** Alt text for the image */
  alt: string;
  /** Fallback content to show when loading fails */
  fallback?: React.ReactNode;
  /** Whether to show a loading skeleton while loading */
  showSkeleton?: boolean;
  /** Additional class for the skeleton */
  skeletonClassName?: string;
  /** Whether clicking the image opens a full-screen viewer */
  enableViewer?: boolean;
  /** Title to display in the viewer */
  viewerTitle?: string;
}

/**
 * Image component that resolves CypherLog server files, fresh upload previews,
 * and external URLs with optional full-screen viewing.
 */
export function MediaImage({
  src,
  alt,
  fallback,
  showSkeleton = true,
  skeletonClassName,
  className,
  enableViewer = false,
  viewerTitle,
  ...props
}: MediaImageProps) {
  const { currentUrl, isLoading: isUrlLoading, hasFailed, reset } = useMediaUrl(src);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    setHasError(false);
    setIsLoaded(false);
  }, [src, currentUrl]);

  const handleLoad = useCallback(() => {
    setIsLoaded(true);
    setHasError(false);
  }, []);

  const handleError = useCallback(() => {
    if (!currentUrl) return;
    setHasError(true);
  }, [currentUrl]);

  const handleRetry = useCallback((e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setHasError(false);
    setIsLoaded(false);
    reset();
  }, [reset]);

  const handleClick = useCallback(() => {
    if (enableViewer && isLoaded) {
      setViewerOpen(true);
    }
  }, [enableViewer, isLoaded]);

  if (hasFailed || hasError) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return (
      <div className={cn(
        "flex flex-col items-center justify-center bg-muted/50 rounded-lg p-4 text-center",
        className
      )}>
        <AlertCircle className="h-8 w-8 text-muted-foreground/50 mb-2" />
        <p className="text-sm text-muted-foreground">Image unavailable</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={handleRetry}
        >
          <RefreshCw className="h-3 w-3 mr-1" />
          Retry
        </Button>
      </div>
    );
  }

  if (isUrlLoading || !currentUrl) {
    return (
      <div className={cn("relative", className)}>
        {showSkeleton ? (
          <Skeleton className={cn("h-full w-full", skeletonClassName || className)} />
        ) : (
          <div className="h-full w-full bg-muted/40 animate-pulse rounded-[inherit]" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    <>
      <div
        className={cn("relative", enableViewer && isLoaded && "cursor-pointer group")}
        onClick={handleClick}
      >
        {/* Skeleton while loading */}
        {showSkeleton && !isLoaded && (
          <Skeleton className={cn("absolute inset-0", skeletonClassName || className)} />
        )}

        {/* Actual image */}
        <img
          src={currentUrl}
          alt={alt}
          className={cn(
            className,
            !isLoaded && showSkeleton && "invisible"
          )}
          onLoad={handleLoad}
          onError={handleError}
          {...props}
        />

        {/* View overlay for clickable images */}
        {enableViewer && isLoaded && (
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
            <Eye className="h-8 w-8 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        )}
      </div>

      {/* File viewer */}
      {enableViewer && (
        <FileViewer
          url={src}
          isOpen={viewerOpen}
          onClose={() => setViewerOpen(false)}
          title={viewerTitle || alt}
        />
      )}
    </>
  );
}

interface MediaDocumentLinkProps {
  /** The document URL */
  href: string;
  /** Document name to display */
  name?: string;
  /** Icon to show before the link */
  icon?: React.ReactNode;
  /** Link text/children */
  children?: React.ReactNode;
  /** Additional className */
  className?: string;
  /** Whether to show external link icon */
  showIcon?: boolean;
  /** Whether to open in viewer (default: true) */
  enableViewer?: boolean;
}

/**
 * Document link with icon and name, opens in-app file viewer
 * 
 * @example
 * ```tsx
 * <MediaDocumentLink
 *   href={doc.url}
 *   name={doc.name}
 *   icon={<FileText className="h-4 w-4" />}
 * />
 * ```
 */
export function MediaDocumentLink({
  href,
  name,
  icon,
  children,
  className,
  showIcon = true,
  enableViewer = true,
}: MediaDocumentLinkProps) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const displayName = children || name || 'View Document';
  
  const handleClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (enableViewer) {
      setViewerOpen(true);
    } else {
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  }, [enableViewer, href]);

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "text-primary hover:underline flex items-center gap-1 text-sm cursor-pointer",
          className
        )}
      >
        {icon || <FileText className="h-4 w-4" />}
        <span className="truncate">{displayName}</span>
        {showIcon && <Eye className="h-3 w-3 shrink-0" />}
      </button>
      
      {enableViewer && (
        <FileViewer
          url={href}
          isOpen={viewerOpen}
          onClose={() => setViewerOpen(false)}
          title={typeof displayName === 'string' ? displayName : name}
        />
      )}
    </>
  );
}
