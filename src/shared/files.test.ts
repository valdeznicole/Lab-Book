import { Capacitor } from '@capacitor/core';
import { Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { saveFile } from './files';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn() } }));
vi.mock('@capacitor/filesystem', () => ({ Directory: { Cache: 'CACHE' }, Filesystem: { writeFile: vi.fn(async () => ({ uri: 'file:///cache/report.xlsx' })) } }));
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn() } }));

it('saves native exports to the cache and opens the Android share sheet', async () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  await saveFile(new Blob(['test']), 'report.xlsx');
  expect(Filesystem.writeFile).toHaveBeenCalledWith({ directory: 'CACHE', path: 'report.xlsx', data: 'dGVzdA==' });
  expect(Share.share).toHaveBeenCalledWith({ title: 'report.xlsx', files: ['file:///cache/report.xlsx'] });
});

it('keeps generated export names inside the app cache', async () => {
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  await saveFile(new Blob(['test']), 'Schedule 2026/2027.xlsx');
  expect(Filesystem.writeFile).toHaveBeenLastCalledWith({ directory: 'CACHE', path: 'Schedule 2026-2027.xlsx', data: 'dGVzdA==' });
});
