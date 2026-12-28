import { runtime, type RuntimeDownloads } from './runtime';

let api: RuntimeDownloads | null = null;

/** Resolve the runtime downloads API once; stays null outside claude.ai. */
export async function initDownloads() {
  try {
    api = await runtime().use('downloads');
  } catch {
    /* not available */
  }
}
export const downloadsAvailable = () => !!api;
/** Rejects when the user cancels. */
export const saveFile = (filename: string, data: string) => api!.save({ filename, data });

/**
 * Save a file: through the claude.ai runtime when available, otherwise as a local browser download
 * (a blob URL; no network). Used by export/import.
 */
export async function downloadFile(filename: string, data: string) {
  if (api) return api.save({ filename, data });
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
