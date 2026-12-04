import { Capacitor } from '@capacitor/core';

export async function saveFile(blob: Blob, filename: string) {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Could not read the export file.'));
      reader.readAsDataURL(blob);
    });
    const { uri } = await Filesystem.writeFile({ path: filename.replace(/[\\/:*?"<>|]/g, '-'), data, directory: Directory.Cache });
    await Share.share({ title: filename, files: [uri] });
    return;
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
