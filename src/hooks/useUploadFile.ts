/**
 * Uploading files to the CypherLog server (SCHEMA §3.3). The relay-era Blossom version is in
 * src/legacy/hooks/useUploadFile.ts.
 *
 * An upload answers NIP-94-shaped tags as before, so screens keep `const [[_, url]] = await
 * uploadFile(file)`; the URL is `cypherlog-file:<sha256>` until the record that names it is saved,
 * which attaches the file to that record.
 */
import { useMutation } from '@tanstack/react-query';

import { useServerSession } from '@/contexts/ServerSessionContext';
import { uploadFile } from '@/lib/api/records';
import { rememberUpload, uploadRef } from '@/lib/api/fileRefs';

/** Kept for screens that still catch it; the server never needs a separate media server. */
export class NoPrivateServerError extends Error {
  constructor() {
    super('No media server configured');
    this.name = 'NoPrivateServerError';
  }
}

export function useUploadFile() {
  const { slug, household } = useServerSession();
  return useMutation({
    mutationFn: async (file: File): Promise<string[][]> => {
      if (!slug) throw new Error('Must be signed in to upload files');
      if (household?.role === 'reader') throw new Error('Readers can view but not add files');
      const r = await uploadFile(slug, file);
      rememberUpload(r.sha256, file);
      return [
        ['url', uploadRef(r.sha256)],
        ['x', r.sha256],
        ['m', r.mime],
        ['size', String(r.bytes)],
        ['name', file.name],
      ];
    },
  });
}

/** Whether this person can upload in the current household. */
export function useCanUploadFiles(): boolean {
  const { status, household } = useServerSession();
  return status === 'signed-in' && !!household && household.role !== 'reader';
}

/**
 * Removing a file is removing it from its record (an edit); the server deletes the bytes when no
 * record uses them. Kept as a no-op so screens that called it still work.
 */
export function useDeleteFile() {
  return useMutation({
    mutationFn: async (_fileUrl: string) => ({ success: true, alreadyDeleted: false }),
  });
}
