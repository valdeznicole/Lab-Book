import { useId, useState, type CSSProperties } from 'react';
import type { Lab, ShownStatus } from '../../../shared/data/types';
import { STATUS_COLOR, STATUS_LABEL, STATUSES } from '../../../shared/ui/ui';
import { CountUp } from '../../../shared/ui/CountUp';

const hoursLabel = (n: number) => `${n.toLocaleString('en-PH', { maximumFractionDigits: 1 })} h`;
const LAB_SHORT: Record<string, string> = { lab1: 'ComLab 1', lab2: 'ComLab 2', netlab: 'NetLab' };
const shortName = (lab: Pick<Lab, 'id' | 'name'>) => LAB_SHORT[lab.id] ?? lab.name;

export function AvailabilityMeter({ value, label }: { value: number; label: string }) {
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="chart-meter min-w-0 flex-1">
    <div className="chart-meter-fill bar-grow" style={{ width: `${value}%` }} />
  </div>;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LAB_COLORS = ['#2563eb', '#ea580c', '#059669', '#7c3aed'];

export function UsageLines({ labs, daily }: {
  labs: Pick<Lab, 'id' | 'name'>[];
  daily: (Record<string, number> | null)[];
}) {
  const id = useId();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const day = selectedDay ?? daily.reduce((last, value, index) => value === null ? last : index, 0);
  const series = labs.map((lab, index) => ({
    ...lab, color: LAB_COLORS[index % LAB_COLORS.length],
    values: daily.map(values => values === null ? null : values[lab.id] ?? 0),
  }));
  const max = Math.max(4, Math.ceil(Math.max(0, ...series.flatMap(lab => lab.values.map(value => value ?? 0))) / 4) * 4);
  const x = (i: number) => 35 + i * 45;
  const y = (value: number) => 142 - value / max * 120;
  return <div>
    <ul aria-label="Lab colors" className="mb-2 flex flex-wrap gap-1.5">
      {series.map(lab => <li key={lab.id} className="small-pill gap-1.5 bg-chalk text-ink">
        <span aria-hidden className="size-2 rounded-full" style={{ background: lab.color }} />{shortName(lab)}
      </li>)}
    </ul>
    <svg viewBox="0 0 320 150" className="block w-full" role="img" aria-label="Lab usage by day this week" aria-describedby={`${id}-description`}>
      <desc id={`${id}-description`}>{series.map(lab => `${lab.name}: ${lab.values.map((value, i) => `${DAYS[i]} ${value === null ? 'upcoming' : hoursLabel(value)}`).join(', ')}`).join('; ') || 'No labs available.'}</desc>
      {[0, 1, 2, 3, 4].map(tick => {
        const value = max * tick / 4;
        return <g key={tick}>
          <line x1="35" x2="305" y1={y(value)} y2={y(value)} stroke="var(--color-line)" strokeDasharray={tick ? '3 3' : undefined} />
          <text x="28" y={y(value) + 4} textAnchor="end" className="fill-muted text-[11px]">{value}</text>
        </g>;
      })}
      {daily[day] != null && <line x1={x(day)} x2={x(day)} y1={y(max)} y2={y(0)} stroke="var(--color-muted)" strokeDasharray="3 3" opacity=".55" />}
      {series.map(lab => <g key={lab.id}>
        {lab.values.map((value, i) => {
          const next = lab.values[i + 1];
          if (value == null || next == null) return null;
          const matching = series.filter(other => other.values[i] === value && other.values[i + 1] === next);
          const shared = matching.length > 1;
          return <line key={i} x1={x(i)} x2={x(i + 1)} y1={y(value)} y2={y(next)} stroke={lab.color} strokeWidth="2"
            strokeDasharray={shared ? `5 ${5 * (matching.length - 1)}` : undefined}
            strokeDashoffset={shared ? -5 * matching.indexOf(lab) : undefined} />;
        })}
      </g>)}
      {series.map((lab, index) => <g key={lab.id}>
        {lab.values.map((value, i) => {
          if (value === null) return null;
          const innerDots = series.slice(index + 1).filter(other => other.values[i] === value).length;
          return <circle key={i} cx={x(i)} cy={y(value)} r={(i === day ? 4 : 2.5) + 2 * innerDots}
            fill={lab.color} stroke="var(--color-panel)" />;
        })}
      </g>)}
      {DAYS.map((label, i) => <rect key={label} x={x(i) - 14} width="28" y="10" height="140" fill="transparent" aria-hidden onPointerEnter={() => setSelectedDay(i)} />)}
    </svg>
    <div className="ml-[4%] mr-[1%] grid grid-cols-7 gap-px" aria-label="Choose day">
      {DAYS.map((label, i) => <button key={label} type="button" aria-pressed={day === i} onClick={() => setSelectedDay(i)} onFocus={() => setSelectedDay(i)}
        className={`rounded-full px-0.5 py-1.5 text-xs ${day === i ? 'bg-accent text-white' : 'text-muted hover:bg-chalk'}`}>{label}</button>)}
    </div>
    <div role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-xs">
      <span className="font-semibold">{DAYS[day]}</span>
      {daily[day] == null ? <span className="text-muted">Upcoming</span> : series.map(lab =>
        <span className="text-muted" key={lab.id}>{shortName(lab)} <b className="text-ink">{hoursLabel(lab.values[day] ?? 0)}</b></span>)}
    </div>
  </div>;
}

export function StatusDonut({ pcs }: { pcs: { shown: ShownStatus }[] }) {
  const id = useId();
  const total = pcs.length;
  const count = (status: ShownStatus) => pcs.filter(pc => pc.shown === status).length;
  const free = count('free');
  const r = 82, c = 2 * Math.PI * r;
  let offset = 0;
  return <div className="flex flex-wrap items-center justify-center gap-5">
    <div className="size-40 max-w-full shrink-0">
      <svg viewBox="0 0 220 220" className="h-full w-full" role="img" aria-label="PC status across all labs" aria-describedby={`${id}-description`}>
        <desc id={`${id}-description`}>{total} PCs, {free} free. {STATUSES.map(s => `${STATUS_LABEL[s]}: ${count(s)}`).join('; ')}.</desc>
        <defs>
          <mask id={`${id}-sweep`}><circle className="donut-sweep" cx="110" cy="110" r={r} fill="none" stroke="white" strokeWidth="20" strokeDasharray={c} style={{ '--c': c } as CSSProperties} /></mask>
        </defs>
        <circle cx="110" cy="110" r={r} fill="none" stroke="var(--color-line)" strokeWidth="18" />
        <g transform="rotate(-90 110 110)">
          <g mask={`url(#${id}-sweep)`}>
            {STATUSES.map(s => {
              const length = count(s) / (total || 1) * c;
              const segment = length ? <circle key={s} cx="110" cy="110" r={r} fill="none" stroke={STATUS_COLOR[s]} strokeWidth="18" strokeDasharray={`${length} ${c - length}`} strokeDashoffset={-offset} /> : null;
              offset += length;
              return segment;
            })}
          </g>
        </g>
        <text x="110" y="113" textAnchor="middle" className="fill-ink text-[38px] font-bold"><CountUp value={free} /></text>
        <text x="110" y="136" textAnchor="middle" className="fill-muted text-[13px]">free now</text>
      </svg>
    </div>
    <ul className="chart-inset grid min-w-40 flex-1 gap-0 px-3 py-1 text-sm">
      {STATUSES.map(s => {
        const n = count(s);
        return <li key={s} className="flex items-center gap-2 border-b border-line py-2 last:border-0">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_COLOR[s] }} />
          <span className="flex-1 text-muted">{STATUS_LABEL[s]}</span><b className="font-semibold">{n}</b>
          <span className="w-10 text-right text-xs text-muted">{Math.round(n / (total || 1) * 100)}%</span>
        </li>;
      })}
    </ul>
    <p className="w-full text-center text-xs text-muted">{total ? `${total} PCs across all labs` : 'No PC data yet'}</p>
  </div>;
}
