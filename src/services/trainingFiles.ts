import { Platform } from 'react-native';
import type { TrainingRecording } from '../domain/types';

export async function saveTrainingAsset(
  id: string,
  sourceUri: string | null,
  metadata: unknown,
): Promise<{ uri: string | null; filename: string }> {
  const filename = `${id}.json`;
  if (Platform.OS === 'web') return { uri: sourceUri, filename };
  try {
    const { Directory, File, Paths } = await import('expo-file-system');
    const dir = new Directory(Paths.document, 'splashcam-training');
    if (!dir.exists) dir.create();
    const manifest = new File(dir, filename);
    if (!manifest.exists) manifest.create();
    await manifest.write(JSON.stringify(metadata, null, 2));
    if (!sourceUri) return { uri: manifest.uri, filename };
    const source = new File(sourceUri);
    if (!source.exists) return { uri: manifest.uri, filename };
    const video = new File(dir, `${id}.mp4`);
    if (video.exists) video.delete();
    source.copy(video);
    return { uri: video.uri, filename: video.name };
  } catch {
    return { uri: sourceUri, filename };
  }
}

export async function exportTraining(records: TrainingRecording[]): Promise<string> {
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), recordings: records }, null, 2);
  const filename = `splashcam-training-${Date.now()}.json`;
  if (Platform.OS === 'web') {
    downloadText(filename, payload, 'application/json');
    return `Downloaded ${records.length} recording${records.length === 1 ? '' : 's'}.`;
  }
  try {
    const { Directory, File, Paths } = await import('expo-file-system');
    const Sharing = await import('expo-sharing');
    const dir = new Directory(Paths.cache, 'splashcam-export');
    if (!dir.exists) dir.create();
    const file = new File(dir, filename);
    if (!file.exists) file.create();
    await file.write(payload);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Export training clips' });
      return 'Opened the share sheet with the training export.';
    }
    return `Saved ${file.uri}`;
  } catch (error) {
    return error instanceof Error ? error.message : 'Export failed.';
  }
}

export async function uploadTraining(records: TrainingRecording[]): Promise<{ uploaded: number; message: string }> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return {
      uploaded: 0,
      message: 'Supabase is not configured. Export the files, or set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.',
    };
  }
  let uploaded = 0;
  const errors: string[] = [];
  for (const record of records) {
    const response = await fetch(`${url}/storage/v1/object/training-clips/${record.id}.json`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        apikey: key,
        'Content-Type': 'application/json',
        'x-upsert': 'true',
      },
      body: JSON.stringify(record),
    });
    if (response.ok) uploaded += 1;
    else errors.push(`${record.id} (${response.status})`);
  }
  if (!uploaded) {
    return { uploaded, message: errors.join(', ') || 'Upload failed.' };
  }
  const suffix = errors.length ? ` Some failed: ${errors.join(', ')}` : '';
  return { uploaded, message: `Uploaded ${uploaded} recording manifest${uploaded === 1 ? '' : 's'}.${suffix}` };
}

function downloadText(filename: string, contents: string, mime: string) {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
