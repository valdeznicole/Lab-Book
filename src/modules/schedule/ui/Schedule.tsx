import { saveFile } from '../../../shared/files';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarClock, Check, ChevronRight, Download, Monitor, Pencil, Plus, Search, Trash2, Upload, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/hooks/auth';
import { useLoad } from '../../../shared/hooks/useLoad';
import { bookingsRepo } from '../../bookings/data/repository';
import { labsRepo } from '../../labs/data/repository';
import { scheduleRepo } from '../data/repository';
import { LAB_CLOSE, LAB_OPEN, manilaNow } from '../../../shared/time';
import { classesOn, termOf } from '../logic/rules';
import type { ClassSchedule, Lab, ScheduleInput } from '../../../shared/data/types';
import { validateSchedule } from '../logic/rules';
import { COLUMNS, rowsToSchedules, schedulesToRows, type Cell } from '../logic/excel';
import { Alert, Button, Empty, Field, fmtDate, fmtTime, Input, Modal, PageHeader, Select, askConfirm, toast } from '../../../shared/ui/ui';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const labDisplayName = (lab?: Lab) => {
  if (!lab) return '';
  if (lab.id === 'lab1' || lab.name.includes('1')) return 'Computer Laboratory 1';
  if (lab.id === 'lab2' || lab.name.includes('2')) return 'Computer Laboratory 2';
  if (lab.id === 'netlab' || lab.name.toLowerCase().includes('netlab') || lab.name.toLowerCase().includes('networking')) return 'Networking Laboratory';
  return lab.name;
};

export default function Schedule() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const labs = useLoad(() => labsRepo.listLabs());
  const list = useLoad(() => scheduleRepo.listSchedules());
  const [edit, setEdit] = useState<ScheduleInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => bookingsRepo.subscribeReservations(list.reload), [list.reload]);

  const today = manilaNow();
  // semester filter: the terms that have classes, newest first; starts on the current term
  const all = list.data ?? [];
  const terms = [...new Map(all.map((r) => { const t = termOf(r.starts_on); return [t.key, t] as const; })).values()]
    .sort((a, b) => b.key.localeCompare(a.key));
  const [term, setTerm] = useState('');
  const current = termOf(today.date).key;
  const shown = term || (terms.some((t) => t.key === current) ? current : terms[0]?.key ?? '');
  const termLabel = terms.find((t) => t.key === shown)?.label ?? termOf(today.date).label;
  const rows = shown === 'all' ? all : all.filter((r) => termOf(r.starts_on).key === shown);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState('');
  const [instructor, setInstructor] = useState('');
  const [labId, setLabId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [mobileDetails, setMobileDetails] = useState(false);
  const activeLab = labs.data?.find(l => l.id === labId) ?? labs.data?.[0];
  const sections = [...new Set(rows.map(r => r.section))].sort();
  const instructors = [...new Set(rows.map(r => r.instructor).filter(Boolean))].sort();
  const filtered = rows.filter(r => (!section || r.section === section) && (!instructor || r.instructor === instructor)
    && `${r.section} ${r.subject} ${r.instructor}`.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = filtered.filter(r => r.lab_id === activeLab?.id).sort((a, b) =>
    a.section.localeCompare(b.section, undefined, { numeric: true }) || a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time) || a.subject.localeCompare(b.subject));
  const selected = visible.find(r => r.id === selectedId);
  const first = rows.reduce((a, r) => (r.starts_on < a ? r.starts_on : a), rows[0]?.starts_on ?? '');
  const last = rows.reduce((a, r) => (r.ends_on > a ? r.ends_on : a), rows[0]?.ends_on ?? '');
  // happening right now (one-day changes apply: a cancelled class isn't 'now', a moved one is at its new time)
  const nowMeetings = classesOn(today.date, all);
  const live = (r: ClassSchedule) => nowMeetings.some((m) => m.schedule_id === r.id && m.start_time <= today.time && today.time < m.end_time);

  async function remove(r: ClassSchedule) {
    if (!(await askConfirm({ title: `Remove ${r.section} ${r.subject}?`, message: `The ${DAYS[r.day_of_week - 1]} class. It moves to the Archive, where an admin can restore it.`, confirmLabel: 'Remove', danger: true }))) return;
    try { await scheduleRepo.deleteSchedule(r.id); await list.reload(); setMobileDetails(false); } catch (e) { setError((e as Error).message); }
  }

  // ---- Excel export / import (exceljs only loads when one of these is used) ----
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ name: string; ok: ScheduleInput[]; problems: string[] } | null>(null);
  const [importing, setImporting] = useState(false);

  async function exportExcel() {
    try {
      const { Workbook } = await import('exceljs');
      const wb = new Workbook();
      const ws = wb.addWorksheet('Class schedule');
      ws.addRow([...COLUMNS]).font = { bold: true };
      schedulesToRows(rows, labs.data ?? []).forEach((r) => ws.addRow(r));
      ws.columns.forEach((c, i) => { c.width = [24, 12, 30, 30, 12, 9, 9, 13, 13][i]; });
      ws.views = [{ state: 'frozen', ySplit: 1 }];
      const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      await saveFile(blob, `ComLab class schedule - ${shown === 'all' ? 'all terms' : termLabel}.xlsx`);
    } catch (e) { setError(`Couldn't create the Excel file: ${(e as Error).message}`); }
  }

  async function readExcel(file: File) {
    if (!/\.xlsx$/i.test(file.name)) { setError('Choose an Excel file (.xlsx).'); return; }
    try {
      const { Workbook } = await import('exceljs');
      const wb = new Workbook();
      await wb.xlsx.load(await file.arrayBuffer());
      const ws = wb.worksheets[0];
      if (!ws) { setError('That Excel file has no sheets.'); return; }
      // plain values: formulas → result, rich text / links → their text
      const plain = (v: unknown): Cell => {
        if (v && typeof v === 'object' && !(v instanceof Date)) {
          const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
          if ('result' in o) return plain(o.result);
          if (o.richText) return o.richText.map((t) => t.text).join('');
          if (typeof o.text === 'string') return o.text;
          return '';
        }
        return v as Cell;
      };
      const sheet: Cell[][] = [];
      ws.eachRow({ includeEmpty: true }, (row) => { sheet.push((row.values as unknown[]).slice(1).map(plain)); });
      setPreview({ name: file.name, ...rowsToSchedules(sheet, labs.data ?? [], all) });
    } catch { setError("Couldn't read that file. Save it as an Excel workbook (.xlsx) and try again."); }
  }

  async function importClasses() {
    if (!preview) return;
    setImporting(true); setError(null);
    const failed: string[] = [];
    for (const c of preview.ok) {
      try { await scheduleRepo.saveSchedule(c); } catch (e) { failed.push(`${c.section} ${c.subject}: ${(e as Error).message}`); }
    }
    setImporting(false);
    await list.reload();
    if (preview.ok[0]) setTerm(termOf(preview.ok[0].starts_on).key);
    setPreview(null);
    if (failed.length) setError(`${failed.length} class(es) were not added: ${failed.join(' · ')}`);
    const added = preview.ok.length - failed.length;
    if (added) toast(`${added} class${added === 1 ? '' : 'es'} added`, preview.ok[0] ? termOf(preview.ok[0].starts_on).label : undefined);
  }

  const blank = (): ScheduleInput => ({
    lab_id: activeLab?.id ?? '', section: '', subject: '', instructor: '', day_of_week: 1,
    start_time: '09:00', end_time: '12:00', starts_on: first || today.date, ends_on: last || today.date,
  });

  return (
    <>
      <PageHeader title="Class schedule"
        sub="Manage recurring classes, teaching assignments and laboratory use."
        actions={isAdmin && labs.data && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={exportExcel} disabled={!rows.length} title="Download this term as an Excel file"><Download size={16} />Export Excel</Button>
            <Button variant="ghost" onClick={() => fileInput.current?.click()} title="Add classes from an Excel file"><Upload size={16} />Import Excel</Button>
            <input ref={fileInput} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readExcel(f); }} />
            <Button onClick={() => setEdit(blank())}><Plus size={16} />Add class</Button>
          </div>
        )} />

      {preview && (
        <Modal open wide title={`Import from ${preview.name}`} onClose={() => setPreview(null)}>
          <div className="grid gap-4">
            <p className="text-sm">
              <b className="text-emerald-700">{preview.ok.length} class{preview.ok.length === 1 ? '' : 'es'} ready to add</b>
              {preview.problems.length > 0 && <> · <b className="text-red-700">{preview.problems.length} row{preview.problems.length === 1 ? '' : 's'} skipped</b></>}
              {preview.ok[0] && <span className="text-muted"> · {termOf(preview.ok[0].starts_on).label}</span>}
            </p>
            {preview.problems.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {preview.problems.map((x) => <li key={x}>{x}</li>)}
              </ul>
            )}
            {preview.ok.length > 0 && (
              <div className="max-h-72 overflow-auto rounded-md border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-chalk"><tr>{COLUMNS.map((c) => <th key={c} className="px-2 py-1.5 font-semibold">{c}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">
                    {schedulesToRows(preview.ok.map((c, i) => ({ ...c, id: String(i) })), labs.data ?? []).map((r, i) => (
                      <tr key={i}>{r.map((v, j) => <td key={j} className="whitespace-nowrap px-2 py-1">{v}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button disabled={!preview.ok.length || importing} onClick={importClasses}>
                {importing ? 'Adding…' : `Add ${preview.ok.length} class${preview.ok.length === 1 ? '' : 'es'}`}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {(error || list.error) && <div className="mb-4"><Alert>{error || list.error}</Alert></div>}

      {labs.error && <Alert>{labs.error}</Alert>}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 min-[100rem]:grid-cols-[2fr_1fr_1fr_1.5fr]">
        <label className="relative block"><Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-3 text-muted" />
          <Input aria-label="Search classes" placeholder="Search subject, section or instructor" className="pl-10" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
        <Select aria-label="Filter by section" value={section} onChange={e => setSection(e.target.value)}><option value="">All sections</option>{sections.map(s => <option key={s}>{s}</option>)}</Select>
        <Select aria-label="Filter by instructor" value={instructor} onChange={e => setInstructor(e.target.value)}><option value="">All instructors</option>{instructors.map(s => <option key={s}>{s}</option>)}</Select>
        <Select aria-label="School term" value={shown} onChange={e => { setTerm(e.target.value); setSection(''); setInstructor(''); }}>
          {!terms.length && <option value="">Current term</option>}
          {terms.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
          {terms.length > 1 && <option value="all">All terms</option>}
        </Select>
      </div>
      <nav aria-label="Laboratories" className="mb-5 grid gap-2 sm:grid-cols-3">
        {labs.data?.map(l => <button key={l.id} type="button" aria-pressed={activeLab?.id === l.id} onClick={() => setLabId(l.id)}
          className={`flex min-w-0 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${activeLab?.id === l.id ? 'border-accent bg-accent text-white shadow-sm' : 'border-line bg-panel text-muted hover:text-ink'}`}>
          <Monitor size={17} className="shrink-0" aria-hidden /><span className="min-w-0 break-words text-center">{l.name}</span><span className={`shrink-0 rounded-full px-2 text-xs ${activeLab?.id === l.id ? 'bg-white/20' : 'bg-chalk'}`}>{filtered.filter(r => r.lab_id === l.id).length}</span>
        </button>)}
      </nav>
      <div className={`grid items-start gap-5 ${selected ? 'xl:grid-cols-[minmax(0,1fr)_19rem] min-[110rem]:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        <section className="min-w-0 rounded-2xl border border-line bg-panel p-4 sm:p-5" aria-label="Class directory">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div><h2 className="text-lg font-bold">{labDisplayName(activeLab) || 'Classes'}</h2><p className="mt-1 text-xs text-muted">{visible.length} recurring class{visible.length === 1 ? '' : 'es'} · sorted by section</p></div>
            <span className="rounded-full bg-chalk px-3 py-1 text-xs text-muted">Class directory</span>
          </div>
          {!visible.length ? <Empty>{list.loading || labs.loading ? 'Loading classes…' : rows.length ? 'No matching classes in this lab. Try another lab or clear the filters.' : 'No classes yet in this term.'}</Empty> :
            <div className={`grid gap-4 md:grid-cols-2 ${selected ? 'xl:grid-cols-1 min-[90rem]:grid-cols-2' : ''}`}>
              {visible.map(r => <button type="button" key={r.id} aria-label={`View ${r.section} ${r.subject}`} aria-pressed={selected?.id === r.id}
                onClick={() => { setSelectedId(r.id); if (!window.matchMedia('(min-width: 1280px)').matches) setMobileDetails(true); }}
                className={`schedule-class-card flex min-w-0 flex-col rounded-xl border p-4 text-left ${selected?.id === r.id ? 'border-accent bg-accent/5 ring-1 ring-accent/20' : 'border-line bg-panel hover:border-accent/50'}`}>
                <div className="mb-3 flex items-center justify-between gap-2"><span className="rounded-md bg-accent/10 px-2 py-1 text-xs font-bold text-accent">{r.section}</span>{selected?.id === r.id && <Check size={17} className="text-accent" aria-hidden />}</div>
                <h3 className="break-words text-base font-bold leading-snug">{r.subject}</h3>
                <p className="mt-3 flex items-start gap-2 text-sm text-muted"><UserRound size={15} className="mt-0.5 shrink-0" aria-hidden />{r.instructor || 'Instructor not assigned'}</p>
                <div className="mt-5 flex flex-wrap gap-2 text-xs"><span className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-chalk px-2 py-2"><CalendarClock size={14} aria-hidden />{DAYS[r.day_of_week - 1].slice(0, 3)} · {fmtTime(r.start_time)}–{fmtTime(r.end_time)}</span>{live(r) && <span className="rounded-lg bg-accent/10 px-2 py-2 font-semibold text-accent">In session</span>}</div>
                <div className="mt-auto flex items-center justify-between gap-2 pt-5 text-xs text-muted"><span>{activeLab?.name}</span><span className="flex items-center gap-1 font-semibold text-accent">View details<ChevronRight size={14} aria-hidden /></span></div>
              </button>)}
            </div>}
        </section>
        {selected && <aside key={selected.id} className="schedule-details-enter hidden min-w-0 xl:sticky xl:top-4 xl:block xl:max-h-[calc(100dvh-2rem)] xl:overflow-y-auto" aria-label="Selected class details">
          <ClassDetails schedule={selected} labs={labs.data ?? []} lab={activeLab} isAdmin={isAdmin} onEdit={() => setEdit(selected)} onArchive={() => remove(selected)} />
        </aside>}
      </div>
      {mobileDetails && selected && <Modal open title="Class details" onClose={() => setMobileDetails(false)}>
        <div key={selected.id} className="schedule-details-enter"><ClassDetails schedule={selected} labs={labs.data ?? []} lab={activeLab} isAdmin={isAdmin} onEdit={() => { setMobileDetails(false); setEdit(selected); }} onArchive={async () => { await remove(selected); }} /></div>
      </Modal>}

      {edit && labs.data && <ScheduleModal s={edit} labs={labs.data} onClose={() => setEdit(null)}
        onSave={async (x) => { await scheduleRepo.saveSchedule(x); setEdit(null); await list.reload(); }} />}
    </>
  );
}

function ClassDetails({ schedule: r, lab, labs, isAdmin, onEdit, onArchive }: {
  schedule: ClassSchedule; lab?: Lab; labs: Lab[]; isAdmin: boolean; onEdit: () => void; onArchive: () => void;
}) {
  return <section className="rounded-2xl border border-line bg-panel p-5">
    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Class details</p>
    <span className="mt-5 inline-block rounded-lg bg-accent/10 px-3 py-1.5 text-sm font-bold text-accent">{r.section}</span>
    <h2 className="mt-3 break-words text-xl font-bold">{r.subject}</h2>
    <p className="mt-3 flex gap-2 text-sm text-muted"><UserRound size={16} className="shrink-0" aria-hidden />{r.instructor || 'Instructor not assigned'}</p>
    <dl className="my-5 grid gap-4 border-y border-line py-5 text-sm">
      <div><dt className="text-xs text-muted">Laboratory</dt><dd className="mt-1 font-medium">{labDisplayName(lab) || r.lab_id}</dd></div>
      <div><dt className="text-xs text-muted">Weekly meeting</dt><dd className="mt-1 font-medium">{DAYS[r.day_of_week - 1]}<br />{fmtTime(r.start_time)}–{fmtTime(r.end_time)}</dd></div>
      <div><dt className="text-xs text-muted">Term dates</dt><dd className="mt-1">{fmtDate(r.starts_on)} – {fmtDate(r.ends_on)}</dd></div>
    </dl>
    <div className="grid gap-2">
      {isAdmin && <Button onClick={onEdit}><Pencil size={15} />Edit class</Button>}
      <Link to="/calendar" className="flex min-h-10 items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-center text-sm font-medium hover:bg-chalk"><CalendarClock size={16} />View in Calendar</Link>
      <p className="text-xs leading-relaxed text-muted">Open a meeting in Calendar to move or cancel that date. The weekly class stays unchanged.</p>
    </div>
    <div className="mt-5 border-t border-line pt-4"><h3 className="text-sm font-semibold">Meeting changes</h3>
      {!r.changes?.length ? <p className="mt-2 text-xs text-muted">No changes to the recurring schedule.</p> :
        <ul className="mt-3 max-h-52 space-y-3 overflow-y-auto text-xs">{[...r.changes].sort((a, b) => a.date.localeCompare(b.date)).map(c => <li key={c.id} className="rounded-lg bg-chalk p-3"><b>{fmtDate(c.date)} · {c.kind === 'activity' ? 'Activity only' : c.kind === 'moved' ? 'Moved' : 'Cancelled'}</b>{c.kind === 'moved' && <p className="mt-1">To {fmtDate(c.new_date!)} · {fmtTime(c.new_start!)}–{fmtTime(c.new_end!)} · {labDisplayName(labs.find(l => l.id === c.new_lab)) || c.new_lab}</p>}{c.note && <p className="mt-1 whitespace-pre-line break-words text-muted">{c.note}</p>}</li>)}</ul>}
    </div>
    {isAdmin && <Button variant="quiet" className="mt-5 w-full text-broken" onClick={onArchive}><Trash2 size={15} />Archive class</Button>}
  </section>;
}

function ScheduleModal({ s, labs, onClose, onSave }:
  { s: ScheduleInput; labs: Lab[]; onClose: () => void; onSave: (x: ScheduleInput) => Promise<void> }) {
  const [f, setF] = useState(s);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof ScheduleInput) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: k === 'day_of_week' ? Number(e.target.value) : e.target.value });
  async function submit(e: FormEvent) {
    e.preventDefault();
    const x = { ...f, section: f.section.trim(), subject: f.subject.trim(), instructor: f.instructor.trim() };
    const errs = validateSchedule(x);
    if (errs.length) return setError(errs.join(' '));
    try { await onSave(x); } catch (err) { setError((err as Error).message); }
  }
  return (
    <Modal open title={s.id ? 'Edit class' : 'Add class'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {error && <Alert>{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Section"><Input value={f.section} onChange={set('section')} placeholder="BSIT 1A" /></Field>
          <Field label="Lab"><Select value={f.lab_id} onChange={set('lab_id')}>{labs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        </div>
        <Field label="Subject"><Input value={f.subject} onChange={set('subject')} placeholder="IT121 Computer Programming 2" /></Field>
        <Field label="Instructor"><Input value={f.instructor} onChange={set('instructor')} /></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Day"><Select value={f.day_of_week} onChange={set('day_of_week')}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</Select></Field>
          <Field label="Start time"><Input type="time" min={LAB_OPEN} max={LAB_CLOSE} value={f.start_time} onChange={set('start_time')} /></Field>
          <Field label="End time"><Input type="time" min={LAB_OPEN} max={LAB_CLOSE} value={f.end_time} onChange={set('end_time')} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First day"><Input type="date" value={f.starts_on} onChange={set('starts_on')} /></Field>
          <Field label="Last day"><Input type="date" value={f.ends_on} onChange={set('ends_on')} /></Field>
        </div>
        <div className="flex justify-end"><Button>Save class</Button></div>
      </form>
    </Modal>
  );
}
