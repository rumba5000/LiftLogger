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
