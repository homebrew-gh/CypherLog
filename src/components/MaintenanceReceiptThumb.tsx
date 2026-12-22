import { useState } from 'react';
import { FileText, Receipt } from 'lucide-react';

import { FileViewer } from '@/components/FileViewer';
import { useBlossomUrl } from '@/hooks/useBlossomUrl';
import { cn } from '@/lib/utils';
import type { MaintenanceCompletion } from '@/lib/types';

interface MaintenanceReceiptThumbProps {
  completion: MaintenanceCompletion;
  /** Compact: icon + "Receipt" link only. Full: small image preview when MIME looks like an image. */
  compact?: boolean;
  className?: string;
}

function isLikelyImage(url: string, mime?: string): boolean {
  if (mime?.startsWith('image/')) return true;
  return /\.(jpe?g|png|gif|webp|heic|heif)(\?|$)/i.test(url);
}

function isLikelyPdf(url: string, mime?: string): boolean {
  if (mime === 'application/pdf') return true;
  return /\.pdf(\?|$)/i.test(url);
}

export function MaintenanceReceiptThumb({
  completion,
  compact = true,
  className,
}: MaintenanceReceiptThumbProps) {
  const url = completion.receiptUrl;
  const [viewerOpen, setViewerOpen] = useState(false);
  const { currentUrl } = useBlossomUrl(url || '');
  if (!url) return null;

  const showThumb = !compact && isLikelyImage(url, completion.receiptMime);
  const isPdf = isLikelyPdf(url, completion.receiptMime);
  const linkLabel = showThumb ? 'Open full size' : isPdf ? 'Open PDF receipt' : 'Receipt';
  const LinkIcon = isPdf && !showThumb ? FileText : Receipt;

  return (
    <div className={cn('space-y-1', className)}>
      {showThumb && currentUrl && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setViewerOpen(true);
          }}
          className="inline-block max-w-full rounded-md border border-green-200 dark:border-green-800 overflow-hidden cursor-pointer"
        >
          <img
            src={currentUrl}
            alt="Maintenance receipt"
            className="max-h-20 w-auto max-w-full object-cover"
            loading="lazy"
          />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setViewerOpen(true);
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline cursor-pointer"
      >
        <LinkIcon className="h-3 w-3 shrink-0" aria-hidden />
        {linkLabel}
      </button>
      <FileViewer
        url={url}
        isOpen={viewerOpen}
        onClose={() => setViewerOpen(false)}
        title="Maintenance Receipt"
      />
    </div>
  );
}
