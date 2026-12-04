import { useState } from 'react';
import { api } from '../../shared/data/api';
import { useLoad } from '../../shared/hooks/useLoad';
import { Alert, Button, Empty, PageHeader, Panel } from '../../shared/ui/ui';

const PAGE_SIZE = 50;
const date = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const releases = 'https://github.com/valdeznicole/Lab-Book/releases';

export default function AppActivity() {
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useLoad(async () => {
    const start = page * PAGE_SIZE;
    return { page, rows: await api.listAppActivity(start, start + PAGE_SIZE) };
  }, [page]);
  const download = useLoad(async () => {
    const response = await fetch('https://api.github.com/repos/valdeznicole/Lab-Book/releases/latest');
    if (!response.ok) throw new Error('Download count unavailable');
    const release = await response.json() as { assets?: { name: string; download_count: number }[] };
    return release.assets?.find(asset => asset.name.endsWith('.apk')) ?? null;
  });
  const rows = data?.page === page ? data.rows : [];

  return (
    <>
      <PageHeader title="App activity" sub="Android app sessions by account and installation. Times are in Manila."
        actions={<Button type="button" variant="ghost" disabled={loading} onClick={() => { void reload(); void download.reload(); }}>Refresh</Button>} />
      <Panel title="Latest APK downloads" className="mb-4">
        <p className="text-sm text-muted">
          {download.data ? <><b className="text-ink">{download.data.download_count.toLocaleString('en-PH')}</b> downloads of {download.data.name}. </> : 'Download totals are available from GitHub. '}
          GitHub reports totals only. <a className="font-medium text-accent hover:underline" href={releases} target="_blank" rel="noreferrer">View releases</a>
        </p>
      </Panel>
      <Panel title="Android activity">
        {error && <Alert>{error}</Alert>}
        {loading && !rows.length && <p role="status" className="text-sm text-muted">Loading app activity…</p>}
        {!loading && !error && !rows.length && <Empty>No Android activity on this page yet.</Empty>}
        <ul className="divide-y divide-line">
          {rows.slice(0, PAGE_SIZE).map(row => (
            <li key={`${row.account_id}:${row.installation_id}`} className="grid gap-3 py-3 text-sm sm:grid-cols-2 xl:grid-cols-[1.15fr_1.15fr_1fr_1fr]">
              <div className="min-w-0 break-words"><b>{row.profiles?.full_name ?? 'Account'}</b><p className="capitalize text-muted">{row.profiles?.role}</p></div>
              <div className="min-w-0 break-words"><b>{row.model}</b><p className="text-muted">Android {row.android_version} · App {row.app_version}</p></div>
              <div><p className="text-xs text-muted">First use</p><time dateTime={row.first_seen_at}>{date.format(new Date(row.first_seen_at))}</time></div>
              <div><p className="text-xs text-muted">Last active</p><time dateTime={row.last_seen_at}>{date.format(new Date(row.last_seen_at))}</time></div>
            </li>
          ))}
        </ul>
        {(page > 0 || rows.length > PAGE_SIZE) && (
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button type="button" size="sm" variant="ghost" disabled={rows.length <= PAGE_SIZE || loading} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        )}
      </Panel>
    </>
  );
}
