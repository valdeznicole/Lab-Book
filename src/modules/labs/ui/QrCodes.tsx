import { printPage } from '../../../shared/print';
import { publicOrigin } from '../../../shared/publicOrigin';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { NavLink, useParams } from 'react-router-dom';
import { Printer, Search } from 'lucide-react';
import QRCode from 'qrcode';
import { useLoad } from '../../../shared/hooks/useLoad';
import { manilaNow } from '../../../shared/time';
import type { CheckIn, Pc } from '../../../shared/data/types';
import { labsRepo } from '../data/repository';
import { Alert, Button, Empty, Input, PageHeader, toast } from '../../../shared/ui/ui';

const LAB_SHORT: Record<string, string> = { lab1: 'ComLab 1', lab2: 'ComLab 2', netlab: 'NetLab' };
const checkInTime = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' });

export default function QrCodes() {
  const { labId = 'lab1' } = useParams();
  const labs = useLoad(() => labsRepo.listLabs());
  return <>
    <div className="print:hidden">
      <PageHeader title="PC QR codes" sub="Print labels for student check-in." />
      {labs.error && <Alert>{labs.error}</Alert>}
      <nav className="mb-4 grid grid-flow-col auto-cols-fr overflow-hidden rounded-lg border border-line bg-panel" aria-label="Lab">
        {labs.data?.map(lab => (
          <NavLink key={lab.id} to={`/qr/${lab.id}`} aria-current={lab.id === labId ? 'page' : undefined}
            className={`min-w-0 border-b-2 px-2 py-3 text-center text-sm font-semibold [overflow-wrap:anywhere] ${lab.id === labId ? 'border-accent text-accent' : 'border-transparent text-muted hover:bg-chalk'}`}>
            {LAB_SHORT[lab.id] ?? lab.name}
          </NavLink>
        ))}
      </nav>
    </div>
    <LabLabels key={labId} labId={labId} labName={LAB_SHORT[labId] ?? labs.data?.find(lab => lab.id === labId)?.name ?? labId} />
  </>;
}

function LabLabels({ labId, labName }: { labId: string; labName: string }) {
  const pcs = useLoad(() => labsRepo.listPcs(labId));
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const [qrError, setQrError] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printIds, setPrintIds] = useState<Set<string> | null>(null);
  const [printing, setPrinting] = useState(false);
  const [checkIns, setCheckIns] = useState<CheckIn[] | null>(null);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    let alive = true;
    setQrError('');
    Promise.all((pcs.data ?? []).map(async pc =>
      [pc.id, await QRCode.toString(`${publicOrigin()}/checkin/${pc.id}`, { type: 'svg', margin: 4, errorCorrectionLevel: 'M' })] as const))
      .then(rows => { if (alive) setSvgs(Object.fromEntries(rows)); })
      .catch(() => { if (alive) setQrError('Could not generate the QR labels. Reload to try again.'); });
    return () => { alive = false; };
  }, [pcs.data]);

  useEffect(() => {
    let alive = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const rows = await labsRepo.listCheckIns(labId, manilaNow().date);
        if (alive) { setCheckIns(rows); setStatusError(false); }
      } catch {
        if (alive) { setCheckIns(null); setStatusError(true); }
      } finally { loading = false; }
    }
    void refresh();
    const interval = window.setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('comlab:resume', refresh);
    return () => {
      alive = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('comlab:resume', refresh);
    };
  }, [labId]);

  const all = pcs.data ?? [];
  const visible = all.filter(pc => pc.label.toLowerCase().includes(query.trim().toLowerCase()));
  const selectedPcs = all.filter(pc => selected.has(pc.id));
  const allVisibleSelected = visible.length > 0 && visible.every(pc => selected.has(pc.id));
  const latest = new Map<string, CheckIn>();
  for (const entry of checkIns ?? []) {
    const previous = latest.get(entry.pc_id);
    if (!previous || Date.parse(entry.checked_in_at) > Date.parse(previous.checked_in_at)) latest.set(entry.pc_id, entry);
  }

  function select(pcs: Pc[], checked: boolean) {
    setSelected(current => {
      const next = new Set(current);
      for (const pc of pcs) {
        if (checked) next.add(pc.id); else next.delete(pc.id);
      }
      return next;
    });
  }

  const ready = (rows: Pc[]) => !qrError && !pcs.error && rows.length > 0 && rows.every(pc => !!svgs[pc.id]);

  async function print(rows: Pc[] | null) {
    if (printing || !ready(rows ?? all)) return;
    // The browser and Android print adapter must see the selected labels before opening print.
    flushSync(() => {
      setPrinting(true);
      setPrintIds(rows ? new Set(rows.map(pc => pc.id)) : null);
    });
    try { await printPage(); }
    catch (error) { toast('Could not print', (error as Error).message, 'error'); }
    finally { setPrinting(false); }
  }

  return <>
    <div className="print:hidden">
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel p-3">
        <label className="relative min-w-0 basis-full sm:max-w-64 sm:flex-[1_1_14rem]">
          <Search size={16} className="pointer-events-none absolute left-3 top-3 text-muted" aria-hidden />
          <Input aria-label="Find a PC" placeholder="Find a PC" value={query} onChange={event => setQuery(event.target.value)} className="pl-9" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allVisibleSelected} disabled={!visible.length}
            onChange={event => select(visible, event.target.checked)}
            ref={input => { if (input) input.indeterminate = !allVisibleSelected && visible.some(pc => selected.has(pc.id)); }}
            className="size-4 accent-[var(--color-accent)]" />
          {query.trim() ? 'Select results' : 'Select all'}
        </label>
        <span className="text-sm text-muted" aria-live="polite">{selectedPcs.length} selected</span>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button disabled={printing || !ready(selectedPcs)} onClick={() => void print(selectedPcs)}><Printer size={16} />Print selected</Button>
          <Button variant="ghost" disabled={printing || !ready(all)} onClick={() => void print(null)}>Print all</Button>
        </div>
      </div>
      {(pcs.error || qrError) && <Alert>{pcs.error || qrError}</Alert>}
      {statusError && <Alert>Check-in status is unavailable. The page will retry automatically.</Alert>}
      {!visible.length && <Empty>{pcs.loading ? 'Loading PCs…' : query.trim() ? 'No PCs match your search.' : 'No PCs in this lab.'}</Empty>}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-3">
        {visible.map(pc => {
          const entry = latest.get(pc.id);
          const status = statusError ? 'Status unavailable' : !checkIns ? 'Loading status…' : !entry
            ? 'No check-in today'
            : entry.checked_out_at ? `Checked out · ${checkInTime.format(new Date(entry.checked_out_at))}`
              : `Checked in · ${checkInTime.format(new Date(entry.checked_in_at))}`;
          return (
            <li key={pc.id} className={`min-w-0 rounded-xl border bg-panel p-3 ${selected.has(pc.id) ? 'border-accent ring-1 ring-accent' : 'border-line'}`}>
              <label className="flex cursor-pointer items-center gap-2 font-semibold">
                <input type="checkbox" checked={selected.has(pc.id)} onChange={event => select([pc], event.target.checked)}
                  className="size-4 shrink-0 accent-[var(--color-accent)]" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{pc.label}</span>
              </label>
              <QrImage svg={svgs[pc.id]} />
              <p className="text-center text-xs text-muted">{labName} · Scan to check in</p>
              <p className={`mt-2 border-t border-line pt-2 text-center text-xs ${entry && !entry.checked_out_at ? 'font-semibold text-ink' : 'text-muted'}`}>{status}</p>
            </li>
          );
        })}
      </ul>
    </div>
    <div className="hidden print:grid print:grid-cols-4 print:gap-2">
      {all.filter(pc => !printIds || printIds.has(pc.id)).map(pc => (
        <figure key={pc.id} className="break-inside-avoid border border-slate-300 bg-white p-2 text-center text-black">
          <QrImage svg={svgs[pc.id]} />
          <figcaption className="mt-1 font-semibold">{pc.label}<span className="block text-[10px] font-normal">{labName} · Scan to check in</span></figcaption>
        </figure>
      ))}
    </div>
  </>;
}

function QrImage({ svg }: { svg?: string }) {
  // SVG generated by qrcode from the app's check-in URL.
  return <div aria-hidden className="mx-auto aspect-square w-full max-w-40 bg-white [&>svg]:block [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg ?? '' }} />;
}
