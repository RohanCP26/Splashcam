import { Platform, Share } from 'react-native';
import { buildShareSvg, shareCaption, type ShareCardInput } from '../domain/share';

export async function exportShareCard(input: ShareCardInput): Promise<string> {
  const svg = buildShareSvg(input);
  const caption = shareCaption(input);
  const filename = `splashcam-${Date.now()}.svg`;
  if (Platform.OS === 'web') {
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'Splashcam', text: caption });
      } catch {
        // The download already happened. A dismissed share sheet is fine.
      }
    }
    return 'Downloaded a 1080×1920 card for TikTok, Reels, and Shorts.';
  }
  try {
    await Share.share({ message: caption });
  } catch {
    // The file share below is the artifact that matters.
  }
  try {
    const { Directory, File, Paths } = await import('expo-file-system');
    const Sharing = await import('expo-sharing');
    const dir = new Directory(Paths.cache, 'splashcam-share');
    if (!dir.exists) dir.create();
    const file = new File(dir, filename);
    if (!file.exists) file.create();
    await file.write(svg);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType: 'image/svg+xml', dialogTitle: 'Share Splashcam clip' });
      return 'Opened the share sheet.';
    }
    return `Saved ${file.uri}`;
  } catch (error) {
    return error instanceof Error ? error.message : 'Could not export the card.';
  }
}
