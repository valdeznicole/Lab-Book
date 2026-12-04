// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const admin = '00000000-0000-0000-0000-000000000001';
const teacher = '00000000-0000-0000-0000-000000000002';
const other = '00000000-0000-0000-0000-000000000003';
const student = '00000000-0000-0000-0000-000000000004';
const cls = '00000000-0000-0000-0000-000000000005';
let db: PGlite;

async function asUser(id: string | null) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
  if (id) await db.exec('set role authenticated');
}

async function addClass(extra = '') {
  await db.exec(`insert into public.class_schedules (id, lab_id, section, subject, instructor, day_of_week, start_time, end_time, starts_on, ends_on)
    values ('${cls}', 'lab1', 'BSIT 1A', 'Test', 'Test Teacher', 1, '09:00', '12:00', '2099-01-01', '2099-03-31') ${extra}`);
}

async function addBooking(date = '2099-01-05', start = '09:00', end = '11:00') {
  const r = await db.query<{ id: string }>(`insert into public.reservations
    (title, lab_id, purpose, date, start_time, end_time) values ('Seminar', 'lab1', 'Test', $1, $2, $3) returning id`, [date, start, end]);
  await db.query("update public.reservations set status = 'approved' where id = $1", [r.rows[0].id]);
}

beforeAll(async () => {
  db = new PGlite();
  // Only Supabase's identity and scheduler infrastructure is stubbed; tables, triggers and RLS are real SQL.
  await db.exec(`create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz, updated_at timestamptz);
    create table auth.identities (user_id uuid, provider text, identity_data jsonb, updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create publication supabase_realtime;`);
  for (const file of readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql') && !f.startsWith('0007_')).sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
  }
  await db.exec(`truncate public.class_schedules cascade;
    insert into auth.users (id, email, raw_user_meta_data) values
      ('${admin}', 'test-admin@smcbi.edu.ph', '{"full_name":"Admin"}'),
      ('${teacher}', 'test-teacher@smcbi.edu.ph', '{"full_name":"Test Teacher"}'),
      ('${other}', 'test-other@smcbi.edu.ph', '{"full_name":"Other Teacher"}'),
      ('${student}', 'test-student@smcbi.edu.ph', '{"full_name":"Student"}');
    update public.profiles set approved = true;
    update public.profiles set role = 'admin' where id = '${admin}';
    update public.profiles set role = 'student' where id = '${student}';
    grant usage on schema public, auth to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;`);
}, 60000);

beforeEach(async () => { await db.exec('begin'); });
afterEach(async () => { await db.exec('rollback'); await asUser(null); });
afterAll(async () => { await db?.close(); });

describe('Android app activity', () => {
  const installation = '00000000-0000-4000-8000-000000000007';
  const record = (account: string, version: string) => db.query(
    'select public.record_app_activity($1, $2, $3, $4, $5)', [account, installation, 'Pixel 8', '15', version],
  );

  it('updates one installation per account while keeping activity visible only to admins', async () => {
    await asUser(student);
    await record(student, '1.5');
    await record(student, '1.6');
    expect((await db.query('select account_id from public.app_activity')).rows).toHaveLength(0);
    await asUser(admin);
    const rows = (await db.query('select account_id, app_version from public.app_activity')).rows;
    expect(rows).toEqual([{ account_id: student, app_version: '1.6' }]);
  });

  it('rejects reports attributed to another account', async () => {
    await asUser(student);
    await expect(record(admin, '1.5')).rejects.toThrow(/not allowed/i);
  });
});

describe('archived account deletion', () => {
  it('can delete a teacher who authored a past class change without changing its history', async () => {
    await asUser(admin); await addClass();
    await db.exec(`select set_config('comlab.restoring', 'on', true);
      update public.class_schedules set starts_on = '2020-01-01' where id = '${cls}';
      insert into public.class_changes (schedule_id, date, kind, created_by, created_by_name)
      values ('${cls}', '2020-01-06', 'cancelled', '${teacher}', 'Test Teacher');
      select set_config('comlab.restoring', 'off', true);
      update public.profiles set archived_at = now() where id = '${teacher}';`);
    await db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher]]);
    expect((await db.query('select created_by, created_by_name from public.class_changes where schedule_id = $1', [cls])).rows)
      .toEqual([{ created_by: null, created_by_name: 'Test Teacher' }]);
  });

  it('does not transfer a deleted teacher’s classes to another account with the same name', async () => {
    await asUser(admin); await addClass();
    await db.exec(`update public.profiles set full_name = 'Test Teacher' where id = '${other}';
      update public.profiles set archived_at = now() where id = '${teacher}';`);
    await db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher]]);
    expect((await db.query('select instructor_id from public.class_schedules where id = $1', [cls])).rows).toEqual([{ instructor_id: null }]);
  });

  it('deletes an archived login and profile but keeps independent student records and classes', async () => {
    await asUser(admin); await addClass();
    await db.exec(`insert into public.students (student_id, full_name, email, course, section, year_level)
      values ('DELETE-TEST', 'Test Teacher', 'test-teacher@smcbi.edu.ph', 'BSIT', 'A', '1st Year');
      update public.profiles set archived_at = now() where id = '${teacher}';`);
    await db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher]]);
    expect((await db.query('select id from public.profiles where id = $1', [teacher])).rows).toHaveLength(0);
    expect((await db.query('select instructor_id from public.class_schedules where id = $1', [cls])).rows).toEqual([{ instructor_id: null }]);
    expect((await db.query("select id from public.students where student_id = 'DELETE-TEST'")).rows).toHaveLength(1);
    await asUser(null);
    expect((await db.query('select id from auth.users where id = $1', [teacher])).rows).toHaveLength(0);
  });

  it('refuses a batch containing an active or missing account before deleting anything', async () => {
    await asUser(admin);
    await db.exec(`update public.profiles set archived_at = now() where id = '${teacher}'`);
    await db.exec('savepoint delete_attempt');
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher, other]])).rejects.toThrow(/archived accounts/i);
    await db.exec('rollback to savepoint delete_attempt');
    expect((await db.query('select id from public.profiles where id = $1', [teacher])).rows).toHaveLength(1);
  });

  it('cascades dependent bookings, events, reports and messages when deleting the login', async () => {
    await asUser(teacher);
    await db.exec(`insert into public.reservations (title, lab_id, purpose, date, start_time, end_time)
      values ('Delete test', 'lab1', 'Test', '2099-01-06', '09:00', '10:00');
      insert into public.events (title, event_date, event_time, event_type) values ('Delete test', '2099-01-06', '09:00', 'personal');
      insert into public.pc_reports (pc_id, problem) values ('lab1-pc01', 'No display');
      insert into public.messages (to_id, body) values ('${admin}', 'Delete test');`);
    await asUser(admin);
    await db.exec(`update public.profiles set archived_at = now() where id = '${teacher}'`);
    await db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher]]);
    expect((await db.query('select id from public.reservations where requester_id = $1', [teacher])).rows).toHaveLength(0);
    expect((await db.query('select id from public.events where owner_id = $1', [teacher])).rows).toHaveLength(0);
    expect((await db.query('select id from public.pc_reports where user_id = $1', [teacher])).rows).toHaveLength(0);
    expect((await db.query('select id from public.messages where from_id = $1 or to_id = $1', [teacher])).rows).toHaveLength(0);
  });

  it('refuses an unknown account and an archived admin caller', async () => {
    await asUser(admin);
    await db.exec('savepoint unknown_account');
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[cls]])).rejects.toThrow(/archived accounts/i);
    await db.exec('rollback to savepoint unknown_account');
    await asUser(null);
    await db.exec(`update public.profiles set archived_at = now() where id = '${admin}'`);
    await asUser(admin);
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[teacher]])).rejects.toThrow(/not allowed/i);
  });

  it.each([teacher, student])('refuses non-admin caller %s', async caller => {
    await asUser(caller);
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[other]])).rejects.toThrow(/not allowed/i);
  });

  it('refuses deleting the caller', async () => {
    await asUser(admin);
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[admin]])).rejects.toThrow(/own account/i);
  });

  it('refuses an empty batch', async () => {
    await asUser(admin);
    await expect(db.query('select public.delete_archived_accounts($1::uuid[])', [[]])).rejects.toThrow(/select at least one/i);
  });
});

describe('database audit regressions', () => {
  it('blocks teacher identity edits while allowing contact edits', async () => {
    await asUser(teacher);
    await expect(db.exec(`update public.profiles set full_name = 'Other Teacher' where id = '${teacher}'`)).rejects.toThrow(/not allowed/i);
  });

  it('allows updating contact details', async () => {
    await asUser(teacher);
    await db.exec(`update public.profiles set phone = '09171234567' where id = '${teacher}'`);
    expect((await db.query<{ phone: string }>(`select phone from public.profiles where id = '${teacher}'`)).rows[0].phone).toBe('09171234567');
  });

  it('uses instructor IDs, including after an admin renames the teacher', async () => {
    await asUser(admin); await addClass();
    await db.exec(`update public.profiles set full_name = 'Renamed Teacher' where id = '${teacher}'`);
    await asUser(teacher);
    await db.exec(`insert into public.class_changes (schedule_id, date, kind) values ('${cls}', '2099-01-05', 'cancelled')`);
    expect((await db.query(`select id from public.class_changes`)).rows).toHaveLength(1);
  });

  it('does not grant another approved teacher access just because their name matches', async () => {
    await asUser(admin); await addClass();
    await db.exec(`update public.profiles set full_name = 'Test Teacher' where id = '${other}'`);
    await asUser(other);
    await expect(db.exec(`insert into public.class_changes (schedule_id, date, kind) values ('${cls}', '2099-01-05', 'cancelled')`)).rejects.toThrow(/only the admin|not allowed/i);
  });

  it('links an instructor without an account when an admin approves their teacher account', async () => {
    await asUser(admin); await addClass();
    await db.exec(`update public.class_schedules set instructor = 'Waiting Teacher' where id = '${cls}'`);
    await asUser(null);
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
      ('00000000-0000-0000-0000-000000000006', 'waiting@smcbi.edu.ph', '{"full_name":"Waiting Teacher"}')`);
    await asUser(admin);
    await db.exec(`update public.profiles set approved = true where email = 'waiting@smcbi.edu.ph'`);
    expect((await db.query<{ instructor_id: string }>(`select instructor_id from public.class_schedules where id = '${cls}'`)).rows[0].instructor_id).toBe('00000000-0000-0000-0000-000000000006');
  });

  it('refuses approving a request after its PC enters maintenance', async () => {
    await asUser(student);
    const r = await db.query<{ id: string }>(`insert into public.reservations (title, lab_id, pc_id, purpose, date, start_time, end_time)
      values ('Practice', 'netlab', 'netlab-pc01', 'Test', '2099-01-06', '09:00', '10:00') returning id`);
    await asUser(admin);
    await db.exec("update public.pcs set status = 'maintenance' where id = 'netlab-pc01'");
    await expect(db.query("update public.reservations set status = 'approved' where id = $1", [r.rows[0].id])).rejects.toThrow(/maintenance/i);
  });

  it('refuses a weekly class over an approved booking', async () => {
    await asUser(admin); await addBooking();
    await expect(addClass()).rejects.toThrow(/conflict|overlap/i);
  });

  it('allows adjacent classes and bookings', async () => {
    await asUser(admin); await addBooking();
    await db.exec(`insert into public.class_schedules (lab_id, section, subject, instructor, day_of_week, start_time, end_time, starts_on, ends_on)
      values ('lab1', 'BSIT 1A', 'Test', 'Test Teacher', 1, '11:00', '12:00', '2099-01-01', '2099-03-31')`);
  });

  it('refuses editing a weekly class over an approved booking', async () => {
    await asUser(admin); await addClass();
    await addBooking('2099-01-05', '13:00', '14:00');
    await expect(db.exec(`update public.class_schedules set start_time = '13:00', end_time = '15:00' where id = '${cls}'`)).rejects.toThrow(/booking|overlap/i);
  });

  it('refuses a new weekly class over a moved meeting', async () => {
    await asUser(admin); await addClass();
    await db.exec(`insert into public.class_changes (schedule_id, date, kind, new_date, new_lab, new_start, new_end)
      values ('${cls}', '2099-01-05', 'moved', '2099-01-06', 'lab1', '09:00', '12:00')`);
    await expect(db.exec(`insert into public.class_schedules
      (lab_id, section, subject, instructor, day_of_week, start_time, end_time, starts_on, ends_on)
      values ('lab1', 'BSIT 2A', 'Another class', 'Other Teacher', 2, '09:00', '12:00', '2099-01-01', '2099-03-31')`)).rejects.toThrow(/class|overlap/i);
  });

  it('refuses moving a meeting over another meeting of the same weekly class', async () => {
    await asUser(admin); await addClass();
    await expect(db.exec(`insert into public.class_changes (schedule_id, date, kind, new_date, new_lab, new_start, new_end)
      values ('${cls}', '2099-01-05', 'moved', '2099-01-12', 'lab1', '10:00', '11:00')`)).rejects.toThrow(/clash|conflict/i);
  });

  it('refuses undoing a cancellation after the slot has been booked', async () => {
    await asUser(admin); await addClass();
    await db.exec(`insert into public.class_changes (schedule_id, date, kind) values ('${cls}', '2099-01-05', 'cancelled')`);
    await addBooking();
    await expect(db.exec(`delete from public.class_changes where schedule_id = '${cls}'`)).rejects.toThrow(/conflict|overlap/i);
  });

  it('archives and restores cancellations and moves with their weekly class', async () => {
    await asUser(admin); await addClass();
    await db.exec(`insert into public.class_changes (schedule_id, date, kind, note) values ('${cls}', '2099-01-05', 'cancelled', 'Keep this');
      insert into public.class_changes (schedule_id, date, kind, new_date, new_lab, new_start, new_end)
      values ('${cls}', '2099-01-12', 'moved', '2099-01-13', 'lab2', '09:00', '12:00');
      select public.archive_row('class', '${cls}');`);
    await addBooking(); // the cancelled day must remain free when restoring
    await db.exec(`select public.restore_row(id) from public.archive where row_id = '${cls}'`);
    expect((await db.query(`select kind, note from public.class_changes where schedule_id = '${cls}' order by date`)).rows)
      .toEqual([{ kind: 'cancelled', note: 'Keep this' }, { kind: 'moved', note: null }]);
    expect((await db.query(`select id from public.archive where row_id = '${cls}'`)).rows).toEqual([]);
  });

  it('retains the archive if restoring the class would overlap a booking', async () => {
    await asUser(admin); await addClass();
    await db.exec(`select public.archive_row('class', '${cls}')`);
    await addBooking();
    await db.exec('savepoint restore_attempt');
    await expect(db.exec(`select public.restore_row(id) from public.archive where row_id = '${cls}'`)).rejects.toThrow(/conflict|overlap/i);
    await db.exec('rollback to savepoint restore_attempt');
    expect((await db.query(`select id from public.archive where row_id = '${cls}'`)).rows).toHaveLength(1);
    expect((await db.query(`select id from public.class_schedules where id = '${cls}'`)).rows).toEqual([]);
  });

  it.each(['cancelled', 'moved', 'maintenance'])('enforces %s at the database check-in boundary', async (kind) => {
    await asUser(admin);
    // An all-day fixture makes this test independent of the wall clock and school opening hours.
    await db.exec(`select set_config('comlab.restoring', 'on', true);
      insert into public.class_schedules (id, lab_id, section, subject, instructor, day_of_week, start_time, end_time, starts_on, ends_on)
      values ('${cls}', 'lab1', 'BSIT 1A', 'Test', 'Test Teacher', extract(isodow from now() at time zone 'Asia/Manila'),
      '00:10', '24:00', (now() at time zone 'Asia/Manila')::date, (now() at time zone 'Asia/Manila')::date);
      select set_config('comlab.restoring', 'off', true);`);
    if (kind === 'maintenance') {
      await db.exec("update public.pcs set status = 'maintenance' where id = 'lab1-pc01'");
    } else if (kind === 'cancelled') {
      await db.exec(`insert into public.class_changes (schedule_id, date, kind) values ('${cls}', (now() at time zone 'Asia/Manila')::date, 'cancelled')`);
    } else {
      await db.exec(`select set_config('comlab.restoring', 'on', true);
        insert into public.class_changes (schedule_id, date, kind, new_date, new_lab, new_start, new_end)
        values ('${cls}', (now() at time zone 'Asia/Manila')::date, 'moved', (now() at time zone 'Asia/Manila')::date, 'lab2', '00:10', '24:00');
        select set_config('comlab.restoring', 'off', true);`);
    }
    await asUser(student);
    if (kind === 'moved') {
      await db.exec("insert into public.checkins (pc_id) values ('lab2-pc01')");
      expect((await db.query(`select pc_id from public.checkins where user_id = '${student}' and checked_out_at is null`)).rows).toEqual([{ pc_id: 'lab2-pc01' }]);
    } else {
      await expect(db.exec("insert into public.checkins (pc_id) values ('lab1-pc01')")).rejects.toThrow(kind === 'maintenance' ? /maintenance/i : /only check in/i);
    }
  });
});
