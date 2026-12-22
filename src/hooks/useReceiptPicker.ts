import { useRef, useState, useCallback, type ChangeEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { useUploadFile, useCanUploadFiles } from '@/hooks/useUploadFile';
import { useCapacitorAndroid } from '@/hooks/useCapacitorAndroid';
import { ReceiptPicker } from '@/lib/capacitor/receiptPickerPlugin';
import { uploadTagsToImetaRow } from '@/lib/maintenanceReceipt';
import { toast } from '@/hooks/useToast';

export const RECEIPT_FILE_ACCEPT = 'image/*,application/pdf';

function isAllowedReceiptFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  if (file.type === 'application/pdf') return true;
  // Some pickers omit MIME; allow by extension
  if (!file.type && /\.pdf$/i.test(file.name)) return true;
  return false;
}

async function localPathToFile(path: string, name: string, mimeType: string): Promise<File> {
  const response = await fetch(Capacitor.convertFileSrc(path));
  if (!response.ok) {
    throw new Error('Could not read the selected receipt file.');
  }
  const blob = await response.blob();
  return new File([blob], name || 'receipt', {
    type: mimeType || blob.type || 'application/octet-stream',
  });
}

export function useReceiptPicker() {
  const { mutateAsync: uploadFile } = useUploadFile();
  const canUploadReceipt = useCanUploadFiles();
  const isAndroidApp = useCapacitorAndroid();
  const receiptInputRef = useRef<HTMLInputElement>(null);

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isPickingReceipt, setIsPickingReceipt] = useState(false);

  const handleReceiptChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) {
      setReceiptFile(null);
      return;
    }
    if (!isAllowedReceiptFile(file)) {
      toast({
        title: 'Unsupported file type',
        description: 'Choose a photo (JPEG, PNG, etc.) or a PDF receipt.',
        variant: 'destructive',
      });
      return;
    }
    setReceiptFile(file);
  }, []);

  const handleChooseReceipt = useCallback(async () => {
    if (isAndroidApp) {
      setIsPickingReceipt(true);
      try {
        const picked = await ReceiptPicker.pickReceipt();
        const file = await localPathToFile(picked.path, picked.name, picked.mimeType);
        if (!isAllowedReceiptFile(file)) {
          toast({
            title: 'Unsupported file type',
            description: 'Choose a photo (JPEG, PNG, etc.) or a PDF receipt.',
            variant: 'destructive',
          });
          return;
        }
        setReceiptFile(file);
      } catch (err) {
        const message = err instanceof Error ? err.message.toLowerCase() : '';
        if (!message.includes('cancel')) {
          toast({
            title: 'Could not open receipt picker',
            description: err instanceof Error ? err.message : 'Please try again.',
            variant: 'destructive',
          });
        }
      } finally {
        setIsPickingReceipt(false);
      }
      return;
    }

    receiptInputRef.current?.click();
  }, [isAndroidApp]);

  const uploadSelectedReceipt = useCallback(async (): Promise<string[] | undefined> => {
    if (!receiptFile) return undefined;
    if (!canUploadReceipt) {
      toast({
        title: 'Uploads unavailable',
        description: 'File uploads are only available to household owners and contributors.',
        variant: 'destructive',
      });
      throw new Error('File uploads unavailable');
    }
    try {
      const uploadTags = await uploadFile(receiptFile);
      return uploadTagsToImetaRow(uploadTags);
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Could not upload receipt file.',
        variant: 'destructive',
      });
      throw err;
    }
  }, [receiptFile, canUploadReceipt, uploadFile]);

  const resetReceipt = useCallback(() => {
    setReceiptFile(null);
  }, []);

  return {
    receiptFile,
    setReceiptFile,
    isPickingReceipt,
    receiptInputRef,
    canUploadReceipt,
    isAndroidApp,
    handleReceiptChange,
    handleChooseReceipt,
    uploadSelectedReceipt,
    resetReceipt,
  };
}
