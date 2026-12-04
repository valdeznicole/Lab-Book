import type {
  ArchivedItem, CheckIn, ClassChangeInput, ClassSchedule, Contact, Message, PcReport, ScheduleInput,
  Lab, LabEvent, Pc, PcStatus, Profile, Reservation, ReservationInput, ResStatus, Role, Student,
} from './types';
import { createMock } from './mock';
import { createSupabaseApi } from './supabase';

export interface SignUpInput {
  full_name: string; email: string; password: string; department: string; course: string;
  account_type?: 'student' | 'teacher';
}
export interface SectionSize { course: string; year_level: string; section: string; n: number }
export interface ReservationFilter { labId?: string; date?: string; status?: ResStatus; mine?: boolean }
export interface Stats {
  students: number; staff: number; teachers: number; courses: number; pending: number; pendingTeachers: number; openReports: number;
}
export type StudentInput = Omit<Student, 'id'> & { id?: string };
export type EventInput = Omit<LabEvent, 'id' | 'owner_id'> & { id?: string };

export interface AppDevice {
  installationId: string;
  model: string;
  androidVersion: string;
  appVersion: string;
}

export interface AppActivityRow {
  account_id: string;
  installation_id: string;
  model: string;
  android_version: string;
  app_version: string;
  first_seen_at: string;
  last_seen_at: string;
  profiles: Pick<Profile, 'full_name' | 'role'> | null;
}

export interface Api {
  demo: boolean;
  getSession(): Promise<Profile | null>;
  onAuthChange(cb: () => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(input: SignUpInput): Promise<void>;
  signOut(): Promise<void>;
  /** Email a password-reset link that opens /reset-password. */
  resetPassword(email: string): Promise<void>;
  /** Set a new password for the signed-in user (after following the reset link). */
  updatePassword(password: string): Promise<void>;
  /** Send the sign-up confirmation email again. */
  resendConfirmation(email: string): Promise<void>;
  recordAppActivity(profileId: string, device: AppDevice): Promise<void>;
  listAppActivity(from: number, to: number): Promise<AppActivityRow[]>;

  listLabs(): Promise<Lab[]>;
  listPcs(labId?: string): Promise<Pc[]>;
  setPcStatus(pcId: string, status: PcStatus, note?: string | null): Promise<void>;
  subscribePcs(labId: string | null, cb: (pc: Pc) => void): () => void;
  /** Fires on any change to bookings, classes, problem reports or accounts. */
  subscribeReservations(cb: () => void): () => void;

  listReservations(f?: ReservationFilter): Promise<Reservation[]>;
  createReservation(input: ReservationInput): Promise<Reservation>;
  reviewReservation(id: string, status: 'approved' | 'rejected' | 'completed' | 'cancelled', notes?: string | null): Promise<void>;
  deleteReservation(id: string): Promise<void>;

  listProfiles(role?: Role): Promise<Profile[]>;
  updateProfile(id: string, patch: Partial<Omit<Profile, 'id' | 'email'>>): Promise<void>;

  listStudents(): Promise<Student[]>;
  /** Enrolled students per section (counts only; any approved user). */
  sectionSizes(): Promise<SectionSize[]>;
  saveStudent(s: StudentInput): Promise<void>;
  deleteStudent(id: string): Promise<void>;

  listEvents(): Promise<LabEvent[]>;
  saveEvent(e: EventInput): Promise<void>;
  deleteEvent(id: string): Promise<void>;

  listSchedules(): Promise<ClassSchedule[]>;
  saveSchedule(s: ScheduleInput): Promise<void>;
  deleteSchedule(id: string): Promise<void>;
  /** Change one meeting of a weekly class (cancel / activity only / move); refused when a move clashes. Replaces an earlier change for that date. */
  saveClassChange(c: ClassChangeInput): Promise<void>;
  /** Undo a one-day change: the meeting goes back to normal. */
  deleteClassChange(id: string): Promise<void>;

  stats(): Promise<Stats>;

  /** Active check-ins from today (optionally for one lab); with `since` (YYYY-MM-DD), every check-in from that day on. */
  listCheckIns(labId?: string, since?: string): Promise<CheckIn[]>;
  /** Student confirms they are sitting at this PC (leaves any earlier seat). */
  checkIn(pcId: string): Promise<CheckIn>;
  checkOut(): Promise<void>;

  /** Problem reports (open only by default), optionally for one lab. */
  listReports(opts?: { labId?: string; all?: boolean }): Promise<PcReport[]>;
  reportProblem(pcId: string, problem: string, note?: string | null): Promise<void>;
  /** Staff: mark the PC broken (with the report as its note) or dismiss the report. */
  resolveReport(id: string, action: 'broken' | 'dismissed'): Promise<void>;
  /** Admin: erase handled reports for good. */
  deleteReports(ids: string[]): Promise<void>;

  // Archive: deleteStudent/deleteReservation/deleteEvent/deleteSchedule move rows here instead of erasing them.
  listArchive(): Promise<ArchivedItem[]>;
  restoreArchived(id: string): Promise<void>;
  /** Permanently erase an archived row. */
  purgeArchived(id: string): Promise<void>;
  /** Admin: erase archived logins and their dependent records in one transaction. */
  deleteArchivedAccounts(ids: string[]): Promise<void>;
  /** Archive (no access) or restore a login. */
  setAccountArchived(profileId: string, archived: boolean): Promise<void>;
  /** Admin: change a login's email (sign-in, profile and matching student record together). */
  updateAccountEmail(profileId: string, email: string): Promise<void>;

  // Messages
  /** Every message I sent or received, oldest first. */
  listMessages(): Promise<Message[]>;
  sendMessage(toId: string, body: string): Promise<void>;
  /** Mark everything `fromId` sent me as read. */
  markRead(fromId: string): Promise<void>;
  /** People I may start a conversation with. */
  messageContacts(): Promise<Contact[]>;
  /** Delete all messages in the conversation with `otherId`. */
  deleteConversation(otherId: string): Promise<void>;
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// No Supabase settings → demo mode with sample data in the browser.
export const api: Api = url && key ? createSupabaseApi(url, key) : createMock();
