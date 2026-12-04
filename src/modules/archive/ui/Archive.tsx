import { useRef, useState, type ReactNode } from 'react';
import { ArchiveRestore, Search, Trash2 } from 'lucide-react';
import { useLoad } from '../../../shared/hooks/useLoad';
import { archiveRepo } from '../data/repository';
import { labsRepo } from '../../labs/data/repository';
import { peopleRepo } from '../../people/data/repository';
import { reportsRepo } from '../../reports/data/repository';
import type { ArchiveKind } from '../../../shared/data/types';
import { Alert, Button, Empty, Input, PageHeader, Panel, askConfirm, toast } from '../../../shared/ui/ui';

const KINDS: { kind: ArchiveKind | 'account' | 'report'; label: string }[] = [
  { kind: 'student', label: 'Student records' },
  { kind: 'account', label: 'Accounts' },
  { kind: 'reservation', label: 'Bookings' },
  { kind: 'event', label: 'Calendar events' },
  { kind: 'class', label: 'Classes' },
  { kind: 'report', label: 'Handled reports' },
];
type Tab = (typeof KINDS)[number]['kind'];
const when = (iso: string) => new Date(iso).toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// One row shape for every tab: what it is, when/why it's here.
type Row = { id: string; title: ReactNode; sub: ReactNode; label: string; date: string; search: string };

// Everything "deleted" lands here. Admins restore it, or erase it for good, one at a time or in bulk.
export default function Archive() {
  const [tab, setTab] = useState<Tab>('student');
  const items = useLoad(() => archiveRepo.listArchive());
  const accounts = useLoad(() => peopleRepo.listProfiles().then((ps) => ps.filter((p) => p.archived_at)));
  const reports = useLoad(() => reportsRepo.listReports({ all: true }).then((rs) => rs.filter((r) => r.resolved_at)));
  const pcs = useLoad(() => labsRepo.listPcs());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const locked = useRef(false);

  const pcLabel = (id: string) => pcs.data?.find((p) => p.id === id)?.label ?? id;
  const rowsFor = (k: Tab): Row[] => {
    if (k === 'account') return (accounts.data ?? []).map((p) => ({
      id: p.id, label: p.full_name,
      title: <>{p.full_name} <span className="text-sm font-normal capitalize text-muted">· {p.role}</span></>,
      sub: p.email, date: p.archived_at!, search: `${p.email} ${p.role}`,
    }));
    if (k === 'report') return (reports.data ?? []).map((r) => ({
      id: r.id, label: `${pcLabel(r.pc_id)}: ${r.problem}`, date: r.resolved_at!, search: `${r.user_name} ${r.note ?? ''}`,
      title: <>{pcLabel(r.pc_id)}: {r.problem}{r.note && <span className="font-normal text-muted"> — {r.note}</span>}</>,
      sub: <>Reported by {r.user_name}, {when(r.created_at)} ·{' '}
        <span className={r.resolution === 'broken' ? 'font-medium text-red-700' : ''}>{r.resolution === 'broken' ? 'Marked broken' : 'Dismissed'}</span></>,
    }));
    return (items.data ?? []).filter((i) => i.kind === k).map((i) => ({
      id: i.id, label: i.label, title: i.label, date: i.archived_at,
      search: [i.archived_by_name, i.data?.student_id, i.data?.course, i.data?.email].filter(Boolean).join(' '),
      sub: [i.data?.student_id, i.data?.course, i.archived_by_name && `Archived by ${i.archived_by_name}`].filter(Boolean).join(' · '),
    }));
  };
  const category = KINDS.find(k => k.kind === tab)!.label;
  const matches = query.trim().toLowerCase();
  const rows = rowsFor(tab).filter(row => `${row.label} ${row.search}`.toLowerCase().includes(matches));
  const loading = tab === 'account' ? accounts.loading : tab === 'report' ? reports.loading : items.loading;
  const loadError = tab === 'account' ? accounts.error : tab === 'report' ? reports.error : items.error;
  // Handled reports are final; every category can be permanently deleted.
  const canRestore = tab !== 'report';

  async function run(ids: string[], what: 'restore' | 'delete', name = '') {
    if (!ids.length || locked.current) return;
    locked.current = true;
    setBusy(true); setError(null);
    try {
      if (what === 'delete' && !(await askConfirm({
        title: ids.length > 1 ? `Delete ${ids.length} items permanently?` : 'Delete permanently?',
        message: `${ids.length > 1 ? `${ids.length} items in ${category}` : `"${name}"`} will be deleted for good. This can't be undone.${tab === 'account' ? ' This also deletes their login, profile, bookings, personal events, check-ins, reports and messages. Independent student records and class schedules are kept.' : ''}`,
        confirmLabel: 'Delete permanently', danger: true,
      }))) return;
      try {
        if (tab === 'account' && what === 'delete') await archiveRepo.deleteArchivedAccounts(ids);
        else if (tab === 'account') for (const id of ids) await peopleRepo.setAccountArchived(id, false);
        else if (tab === 'report') await reportsRepo.deleteReports(ids);
        else for (const id of ids) await (what === 'restore' ? archiveRepo.restoreArchived(id) : archiveRepo.purgeArchived(id));
        toast(what === 'restore' ? `Restored ${ids.length === 1 ? '1 item' : `${ids.length} items`}` : `Deleted ${ids.length === 1 ? '1 item' : `${ids.length} items`} for good`);
      } finally {
        setPicked(new Set());
        if (tab === 'account' && what === 'delete') await Promise.all([accounts.reload(), reports.reload(), items.reload()]);
        else await (tab === 'account' ? accounts.reload() : tab === 'report' ? reports.reload() : items.reload());
      }
    } catch (e) { setError((e as Error).message); }
    finally { locked.current = false; setBusy(false); }
  }
  const restore = (ids: string[]) => run(ids, 'restore');
  const erase = (ids: string[], name: string) => run(ids, 'delete', name);

  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.id));
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const chosen = rows.filter((r) => picked.has(r.id));

  return (
    <>
      <PageHeader title="Archive" sub="Restore archived items or delete them permanently." />
      <nav className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-panel sm:grid-cols-3 xl:grid-cols-6" aria-label="Archive type">
        {KINDS.map(k => (
          <button key={k.kind} type="button" disabled={busy} aria-pressed={tab === k.kind}
            onClick={() => { setTab(k.kind); setQuery(''); setPicked(new Set()); setError(null); }}
            className={`flex min-h-12 min-w-0 flex-wrap items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-center text-sm font-semibold ${tab === k.kind ? 'border-accent text-accent' : 'border-transparent text-muted hover:bg-chalk'}`}>
            {k.label}<span className="rounded-full bg-chalk px-1.5 text-xs tabular-nums">{rowsFor(k.kind).length}</span>
          </button>
        ))}
      </nav>
      {(error || loadError) && <div className="mb-4"><Alert>{error || loadError}</Alert></div>}
      <Panel className="min-w-0 border border-line">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 text-sm">
          <label className="relative min-w-0 basis-full sm:max-w-sm sm:flex-[1_1_14rem]">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-3 text-muted" />
            <Input type="search" aria-label={`Search archived ${category.toLowerCase()}`} placeholder={`Search archived ${category.toLowerCase()}`}
              className="pl-9" value={query} disabled={busy} onChange={e => { setQuery(e.target.value); setPicked(new Set()); }} />
          </label>
          {rows.length > 0 && <>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" disabled={busy} className="size-4 accent-[var(--color-accent)]" checked={allPicked}
                ref={input => { if (input) input.indeterminate = !allPicked && chosen.length > 0; }}
                onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map(r => r.id)))} />
              {matches ? 'Select results' : 'Select all'}
            </label>
            <span aria-live="polite" className="text-muted">{chosen.length} selected</span>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {chosen.length > 0 ? <>
                {canRestore && <Button size="sm" variant="ghost" disabled={busy} onClick={() => restore(chosen.map(r => r.id))}><ArchiveRestore size={14} />Restore selected</Button>}
                <Button size="sm" variant="ghost" className="text-broken" disabled={busy} onClick={() => erase(chosen.map(r => r.id), chosen[0].label)}><Trash2 size={14} />Delete selected</Button>
                <Button size="sm" variant="quiet" disabled={busy} onClick={() => setPicked(new Set())}>Clear</Button>
              </> : !matches && (
                <Button size="sm" variant="quiet" className="text-broken" disabled={busy} onClick={() => erase(rows.map(r => r.id), rows[0].label)}>
                  <Trash2 size={14} />Delete all ({rows.length})
                </Button>
              )}
            </div>
          </>}
        </div>
        {!rows.length ? <Empty>{loading ? 'Loading…' : matches ? 'No archived items match your search.' : `No archived ${category.toLowerCase()}.`}</Empty> : (
          <>
            <div aria-hidden className="hidden grid-cols-[1rem_minmax(0,1fr)_10rem_16rem] gap-3 border-b border-line px-4 py-2.5 text-xs font-semibold text-muted xl:grid">
              <span /><span>{category}</span><span>{tab === 'report' ? 'Handled on' : 'Archived on'}</span><span>Actions</span>
            </div>
            <ul className="divide-y divide-line">
              {rows.map(r => (
                <li key={r.id} className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-4 py-3 text-sm xl:grid-cols-[1rem_minmax(0,1fr)_10rem_16rem] xl:items-center">
                  <input type="checkbox" aria-label={`Select ${r.label}`} className="mt-1 size-4 accent-[var(--color-accent)] xl:mt-0"
                    disabled={busy} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="font-semibold">{r.title}</p>
                    {r.sub && <p className="mt-0.5 text-muted">{r.sub}</p>}
                  </div>
                  <time dateTime={r.date} className="col-start-2 text-xs text-muted xl:col-auto"><span className="xl:hidden">{tab === 'report' ? 'Handled' : 'Archived'} · </span>{when(r.date)}</time>
                  <div className="col-start-2 flex flex-wrap gap-2 xl:col-auto">
                    {canRestore && <Button size="sm" variant="ghost" disabled={busy} onClick={() => restore([r.id])}>
                      <ArchiveRestore size={14} />{tab === 'account' ? 'Restore access' : 'Restore'}
                    </Button>}
                    <Button size="sm" variant="quiet" className="text-broken" disabled={busy} onClick={() => erase([r.id], r.label)}>
                      <Trash2 size={14} />Delete permanently
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </>
  );
}
