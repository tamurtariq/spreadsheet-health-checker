import { parseCsvRows } from './csvRows';

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    self.postMessage({ parsed: await parseCsvRows(data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Cannot read CSV.' });
  }
};
