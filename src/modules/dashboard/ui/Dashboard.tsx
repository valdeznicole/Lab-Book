import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CalendarDays, ClipboardList, MessageCircle, Monitor, Users, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../auth/hooks/auth';
import { useLabLive } from '../../labs/hooks/useLabLive';
import { useLoad } from '../../../shared/hooks/useLoad';
import { bookingsRepo } from '../../bookings/data/repository';
import { calendarRepo } from '../../calendar/data/repository';
import { dashboardRepo } from '../data/repository';
import { labsRepo } from '../../labs/data/repository';
import { scheduleRepo } from '../../schedule/data/repository';
import { classesOn } from '../../schedule/logic/rules';
import { isoWeekday, manilaNow } from '../../../shared/time';
import { usedHours } from '../../bookings/logic/rules';
import { useMessages } from '../../messages/hooks/useMessages';
import { Button, Empty, fmtDate, fmtTime, ResBadge } from '../../../shared/ui/ui';
import { CountUp } from '../../../shared/ui/CountUp';
import { AvailabilityMeter, StatusDonut, UsageLines } from './DashboardCharts';

const labDisplayName = (name: string) => {
  if (name.includes('1')) return 'Computer Laboratory 1';
  if (name.includes('2')) return 'Computer Laboratory 2';
  if (name.toLowerCase().includes('net')) return 'Networking Laboratory';
  return name;
};
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export default function Dashboard() {
  const { profile } = useAuth();
  const isTeacher = profile?.role === 'teacher';
  const isAdmin = profile?.role === 'admin';
  const today = manilaNow().date;
  const labs = useLoad(() => labsRepo.listLabs());
  const { pcs } = useLabLive(null);
  const stats = useLoad(() => (isTeacher ? Promise.resolve(null) : dashboardRepo.stats()), [isTeacher]);
  const res = useLoad(() => bookingsRepo.listReservations({ mine: isTeacher }), [isTeacher]);
  const allApproved = useLoad(() => bookingsRepo.listReservations({ status: 'approved' }));
  const monday = addDays(today, 1 - isoWeekday(today));
  const allBookings = useLoad(() => bookingsRepo.listReservations());
  const weekCheckIns = useLoad(() => labsRepo.listCheckIns(undefined, monday).catch(() => []), [monday]);
  const classes = useLoad(() => scheduleRepo.listSchedules());
  const events = useLoad(() => calendarRepo.listEvents());
  const { unread: unreadMsg } = useMessages();
  useEffect(() => bookingsRepo.subscribeReservations(() => { res.reload(); stats.reload(); allApproved.reload(); classes.reload(); }), [res.reload, stats.reload, allApproved.reload, classes.reload]);

  const labName = (id: string) => labDisplayName(labs.data?.find((l) => l.id === id)?.name ?? id);
  const pcLabel = (id: string | null) => (id ? pcs.find((p) => p.id === id)?.label : 'whole lab');
  const all = res.data ?? [];
  // Approved bookings still to come (later today or any later day), soonest first.
  const nowT = manilaNow();
  const upcoming = (allApproved.data ?? []).filter((r) => r.date > today || (r.date === today && nowT.time < r.start_time))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));

  const todays = [...(allApproved.data ?? []).filter((r) => r.date === today), ...classesOn(today, classes.data ?? [])]
    .filter((r) => !isTeacher || r.requester_id === profile?.id || r.id.startsWith('class-'))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const pending = all.filter((r) => r.status === 'pending').sort((a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time));
  const nextEvents = (events.data ?? []).filter((e) => e.event_date >= today).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 4);

  const week7 = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // Count elapsed class hours and approved bookings with a check-in, using the same rule per day.
  const dailyUsage = week7.map(date => date > today ? null : usedHours(
    [...(allBookings.data ?? []).filter(booking => booking.date === date), ...classesOn(date, classes.data ?? [])],
    weekCheckIns.data ?? [], nowT,
  ));

  const free = pcs.filter((p) => p.shown === 'free').length;
  const classesToday = classesOn(today, classes.data ?? []).length;
  const first = profile?.full_name.split(' ')[0] ?? '';
  const waiting = isTeacher ? pending.length : stats.data?.pending ?? pending.length;
  const totalHours = dailyUsage.flatMap(day => Object.values(day ?? {})).reduce((total, hours) => total + hours, 0);
  const laterToday = todays.filter((r) => r.end_time > nowT.time);
  const nextEvent = nextEvents[0];
  // headline words blur in one after another
  const words = (text: string, from = 0) => text.split(' ').map((w, i) => (
    <span key={i} className="hero-word" style={{ ['--i' as string]: from + i }}>{w}&nbsp;</span>
  ));

  return (
    <>
      {/* 1 · greeting + quick actions */}
      <section className="relative mb-8 grid items-center gap-6 xl:grid-cols-[minmax(0,27rem)_1fr]">
        {/* soft floating dots behind the greeting */}
        <span aria-hidden className="float-dot pointer-events-none absolute -left-3 top-2 h-3 w-3 rounded-full bg-accent/25" />
        <span aria-hidden className="float-dot pointer-events-none absolute left-88 top-6 h-2 w-2 rounded-full bg-amber-400/60 [animation-delay:-2s]" />
        <span aria-hidden className="float-dot pointer-events-none absolute bottom-0 left-40 h-6 w-6 rounded-full border-2 border-accent/20 [animation-delay:-4s]" />
        <div className="relative">
          <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-ink sm:text-5xl">
            <span className="sr-only">Overview. </span>
            {words(`Hi, ${first}!`)}<br />{words("What's happening in the labs today?", 2)}
          </h1>
          <p className="mt-4 max-w-md text-muted">
            {fmtDate(today)} · <b className="font-semibold text-ink">{classesToday}</b> class{classesToday === 1 ? '' : 'es'} today,{' '}
            <b className="font-semibold text-ink">{free}</b> of {pcs.length} PCs free right now
            {waiting > 0 && <>, <b className="font-semibold text-ink">{waiting}</b> request{waiting === 1 ? '' : 's'} waiting</>}.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <ActionTile to="/labs" icon={Monitor} title="Open the labs" sub="3D view and floor plan, live" />
          <ActionTile to="/reservations" icon={ClipboardList} title="Reservations" sub={waiting > 0 ? `${waiting} pending request${waiting > 1 ? 's' : ''}` : 'View all bookings'} badge={waiting || undefined} />
          <ActionTile to="/schedule" icon={CalendarClock} title="Class schedule" sub="Weekly classes by semester" />
          <ActionTile to="/messages" icon={MessageCircle} title="Messages" sub={unreadMsg ? `${unreadMsg} unread` : 'Chat with the lab office'} badge={unreadMsg} />
        </div>
      </section>

      {/* 2 · approvals · upcoming bookings · this week */}
      <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="card p-5">
          <CardHead title={isTeacher ? 'My pending requests' : 'Waiting for approval'} to={pending.length ? '/reservations?status=pending' : undefined} link="Review all" />
          {pending.length === 0 ? <Empty>Nothing waiting. You're all caught up.</Empty> : (
            <ul className="grid gap-3">
              {pending.slice(0, 3).map((r) => (
                <li key={r.id} className="rounded-2xl border border-line bg-panel p-3.5 shadow-sm">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">{r.title}<span className="h-1.5 w-1.5 rounded-full bg-amber-500" /></p>
                  <p className="mt-0.5 truncate text-xs text-muted">{isTeacher ? labName(r.lab_id) : r.requester_name} · {pcLabel(r.pc_id)}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                    <span className="flex items-center gap-1"><CalendarDays size={13} />{fmtDate(r.date)}, {fmtTime(r.start_time)}–{fmtTime(r.end_time)}</span>
                    {isAdmin ? <Link to="/reservations?status=pending" className="font-semibold text-accent hover:underline">Review</Link> : <ResBadge status={r.status} />}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card flex flex-col p-5">
          <CardHead title="Upcoming bookings" to="/reservations?status=approved" link="All bookings" />
          {upcoming.length === 0 ? <Empty>No approved bookings coming up.</Empty> : (
            <ul className="grid gap-3">
              {upcoming.slice(0, 2).map((r) => (
                <li key={r.id} className="rounded-2xl border border-line bg-panel p-3.5 shadow-sm">
                  <p className="text-xs"><span className="font-semibold text-accent">{labName(r.lab_id)}</span> <span className="text-muted">{pcLabel(r.pc_id)}</span></p>
                  <div className="mt-1 flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{r.title}</p>
                    <span className={`shrink-0 small-pill ${r.date === today ? 'bg-accent/10 text-accent' : 'bg-chalk text-muted'}`}>
                      {r.date === today ? 'Today' : fmtDate(r.date)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="small-pill bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">{fmtTime(r.start_time)}–{fmtTime(r.end_time)}</span>
                    <span className="truncate text-muted">{r.requester_name}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0 p-5">
          <CardHead title={new Date(`${today}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })} to="/calendar" link="Calendar" />
          <div className="grid grid-cols-7 text-center text-[11px] text-muted">
            {week7.map((d) => (
              <Link key={d} to="/calendar" className="grid min-w-0 justify-items-center gap-1.5 py-1">
                <span>{new Date(`${d}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', timeZone: 'UTC' }).slice(0, 2)}</span>
                <span className={`grid aspect-square w-full max-w-9 place-items-center rounded-md text-sm font-semibold ${d === today ? 'bg-accent text-white' : 'text-ink'}`}>{Number(d.slice(8))}</span>
              </Link>
            ))}
          </div>
          {laterToday.length === 0 ? <p className="mt-4 text-sm text-muted">Nothing else in the labs today.</p> : (
            <ul className="mt-3 grid grid-cols-1 gap-1">
              {laterToday.slice(0, 3).map((r) => (
                <li key={r.id} className="min-w-0">
                  <p className="flex items-center gap-2 text-[11px] font-medium text-muted">{fmtTime(r.start_time)}–{fmtTime(r.end_time)}<span className="h-px flex-1 bg-line" /></p>
                  <div className="flex items-center gap-3 py-1.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-chalk text-accent">{r.id.startsWith('class-') ? <Users size={16} /> : <CalendarClock size={16} />}</span>
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium text-ink [overflow-wrap:anywhere]">{r.title}</p><p className="text-xs text-muted [overflow-wrap:anywhere]">{labName(r.lab_id)} · {r.requester_name}</p></div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 3 · labs right now · lab time this week · PC status + next event */}
      <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-2 min-[110rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <section className="chart-card min-w-0 p-5">
          <CardHead title="Labs right now" to="/labs" link="Open the labs" />
          <ul className="chart-inset grid gap-2 p-2">
            {labs.data?.map((l) => {
              const mine = pcs.filter((p) => p.lab_id === l.id);
              const lf = mine.filter((p) => p.shown === 'free').length;
              const used = mine.filter((p) => p.shown === 'in_use' || p.shown === 'reserved').length;
              const pct = mine.length ? Math.round((lf / mine.length) * 100) : 0;
              const later = upcoming.filter((r) => r.lab_id === l.id).length;
              return (
                <li key={l.id}>
                  <Link to={`/labs/${l.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 rounded-xl p-3 hover:bg-panel/60">
                    <div className="min-w-0"><p className="text-sm font-semibold leading-tight text-ink">{labName(l.id)}</p><p className="mt-1 text-xs text-muted">{mine.length} PCs{later > 0 && ` · ${later} booking${later > 1 ? 's' : ''} ahead`}</p></div>
                    <span className="text-right text-sm font-semibold text-accent">{pct}%<span className="block text-[11px] font-normal text-muted">free</span></span>
                    <div className="col-span-2"><AvailabilityMeter value={pct} label={`${labName(l.id)} free PCs`} /></div>
                    <span className="text-xs text-muted">{lf} free · {used} in use or reserved</span>
                    <ArrowRight size={14} className="text-accent" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="chart-card min-w-0 p-5">
          <CardHead title="Lab time used this week" to="/calendar" link="Calendar" />
          <div className="mb-5 flex items-end justify-between gap-3">
            <p className="font-cond text-4xl font-bold tracking-tight text-ink"><CountUp value={Math.round(totalHours * 10) / 10} decimals={totalHours % 1 ? 1 : 0} /><span className="ml-1 text-xl font-medium text-muted">h</span></p>
            <span className="pb-1 text-xs text-muted">Across all labs</span>
          </div>
          <UsageLines labs={labs.data ?? []} daily={dailyUsage} />
        </section>

        <div className="grid min-w-0 gap-5 xl:col-span-2 xl:grid-cols-2 min-[110rem]:col-span-1 min-[110rem]:grid-cols-1">
          <section className="chart-card min-w-0 p-5">
            <CardHead title="PC status" to="/labs" link="Labs" />
            <StatusDonut pcs={pcs} />
          </section>
          <section className="card p-5">
            <CardHead title="Next event" to="/calendar" link="Calendar" />
            {nextEvent ? (
              <>
                <p className="flex items-center gap-2 text-sm text-muted"><span className="h-1.5 w-1.5 rounded-full bg-accent" />{fmtDate(nextEvent.event_date)} at {fmtTime(nextEvent.event_time)}</p>
                <p className="mt-2 font-semibold text-ink">{nextEvent.title}</p>
                {nextEvent.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{nextEvent.description}</p>}
                <div className="mt-3 flex gap-2">
                  <Link to="/calendar"><Button size="sm" variant="ghost">See the day</Button></Link>
                  <Link to="/reservations?new=1"><Button size="sm">Book a lab</Button></Link>
                </div>
              </>
            ) : <Empty>No upcoming events.</Empty>}
          </section>
        </div>
      </div>

      {isAdmin && stats.data && (
        <section className="card p-5">
          <CardHead title="People" to="/people/teachers" link="Manage" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([['Students', stats.data.students, '/people/students'], ['Teachers', stats.data.teachers, '/people/teachers'],
              ['Staff', stats.data.staff, '/people/staff'], ['New sign-ups', stats.data.pendingTeachers, '/people/teachers']] as const).map(([label, n, to]) => (
              <Link key={label} to={to} className="rounded-2xl bg-chalk/70 p-4 transition-colors hover:bg-accent-soft">
                <p className="text-xs text-muted">{label}</p><p className="text-2xl font-bold"><CountUp value={n} /></p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

// a quick-action tile: big icon, title, one line
function ActionTile({ to, icon: Icon, title, sub, badge }: { to: string; icon: LucideIcon; title: string; sub: string; badge?: number }) {
  return (
    <Link to={to} className="card lift group relative flex min-h-44 flex-col justify-between p-4">
      {badge ? <span className="absolute right-3 top-3 grid h-5 min-w-5 place-items-center rounded-full bg-broken px-1 text-[10px] font-bold text-white">{badge}</span> : null}
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-accent-soft text-accent transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110">
        <Icon size={30} strokeWidth={1.75} className="bob-on-hover" />
      </span>
      <span><span className="block text-sm font-semibold text-ink">{title}</span><span className="block text-xs text-muted">{sub}</span></span>
    </Link>
  );
}

function CardHead({ title, to, link }: { title: string; to?: string; link?: string }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {to && link && <Link to={to} className="text-sm font-medium text-muted hover:text-accent">{link}</Link>}
    </div>
  );
}
