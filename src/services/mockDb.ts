import { v4 as uuidv4 } from 'uuid';
import { db } from './firebase';
import { ref, set as firebaseSet, update as firebaseUpdate, increment, onValue, get as firebaseGet, runTransaction } from 'firebase/database';
import { planWeeklyStarBookings, localDateKey, lastWeeklyStarBoundary, WEEKLY_STAR_MAX, flattenWeeklyTasks } from './weeklyStars';
import type { WeeklyStarTask } from './weeklyStars';
import {
  VOCAB_POOL_ID,
  claimPendingChest,
  consolidateVocabularyPool,
  createExchangeRequest,
  normalizeChildProfile,
  normalizeGamificationSettings,
  normalizeGamificationState,
  recordGamificationAnswer,
  resolveExchangeRequest,
  spendDiamondsForArcadeRound,
} from '../pages/vocabGamification';
import type {
  AnswerGamificationOutcome,
  VocabChildGamification,
  VocabDiamondExchangeRequest,
  VocabGamificationSettings,
  VocabGamificationState,
} from '../pages/vocabGamification';
import {
  normalizeSpellingStore,
  spellingKindToGamificationMode,
} from '../pages/spellingEngine';
import type { CustomSpellingWord, SpellingStoreState } from '../pages/spellingEngine';
import type { SpellingTaskKind } from '../pages/spellingData';
import {
  normalizeArcadeStore,
  recordArcadeScoreInStore,
  type ArcadeGameId,
  type ArcadeStoreState,
} from '../components/Arcade/arcadeTypes';
import {
  ARCADE_STORE_KEY,
  SPELLING_STORE_KEY,
  VOCAB_GAMIFICATION_KEY,
  isSafeRtdbKeySegment,
  mergeVocabularySnapshots,
  normalizeVocabularyRaw,
  sanitizeFirebaseValue,
} from './vocabSync';

export type ThemeColor = 'indigo' | 'rose' | 'emerald' | 'amber' | 'cyan' | 'violet' | 'slate' | 'teal' | 'pink' | 'blue' | 'coral' | 'lime' | 'grape' | 'ocean' | 'sunset' | 'mint' | 'crimson' | 'gold';
export type FontSize = 'small' | 'base' | 'large';

export interface SmartHomeSection {
  id: string;
  title: string;
  entityIds: string[];
}

export interface SmartHomeLayout {
  sections: SmartHomeSection[];
}

// Types
export interface User {
  id: string; // The user's typed alias (e.g. "Markus")
  uid?: string; // Firebase Authentication UID
  avatar: string; // Emoji
  avatarColor?: string; // Hintergrundfarbe für den Avatar-Kreis (klassisch)
  isAdmin?: boolean;
  isSetupComplete?: boolean;
  isChild?: boolean;
  unlockedGames?: string[];
  defaultPath?: string;
  themeColor?: ThemeColor;
  fontSize?: FontSize;
  /** Wochenaufgaben des Kindes (werden jeden Sonntagabend gebucht). */
  weeklyTasks?: WeeklyStarTask[];
  /** Persönliche Smart-Home-Ansicht (eigene Gruppen & gepinnte Rollläden/Lampen). */
  smartHomeLayout?: SmartHomeLayout;
}

export interface BudgetItem {
  id: string;
  title: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  createdAt: number;
  createdBy: string; // User ID
}

export interface NoteItem {
  id: string;
  title?: string;
  content: string;
  isShared: boolean;
  createdAt: number;
  createdBy: string; // User ID
}

export interface TaskItem {
  id: string;
  content: string;
  isShared: boolean;
  isDone: boolean;
  priority: 1 | 2 | 3;
  dueDate?: string;
  assignedTo?: string[];
  icon?: string; // Icon-Name aus TASK_ICONS (z.B. 'AlertTriangle', 'Star', 'Heart')
  createdAt: number;
  completedAt?: number;
  createdBy: string; // User ID
}

export interface MealTemplate {
  id: string;
  title: string;
  emoji: string;
  createdBy: string;
}

export interface MealPlanItem {
  id: string;
  templateId: string;
  date: string; // YYYY-MM-DD
  status: 'PENDING' | 'APPROVED';
  requestedBy: string; // User ID
  createdAt: number;
}

export interface RewardRequest {
  id: string;
  childId: string;
  stars: number; // Positive = spending, Negative = earning/bonus
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: number;
  acknowledged?: boolean;
  taskId?: string; // If this comes from a completed task
  description?: string; // Optional description
}

export interface ScoreEntry {
  gameId: string;
  childId: string;
  score: number;
}

// --- Wochen-Sterne -------------------------------------------------------
// Logik liegt in ./weeklyStars (ohne Firebase, dadurch testbar).
export {
  WEEKLY_STAR_WEEKDAY,
  WEEKLY_STAR_HOUR,
  WEEKLY_STAR_MAX,
  localDateKey,
  lastWeeklyStarBoundary,
  nextWeeklyStarBoundary,
  weeklyStarRewardId,
  planWeeklyStarBookings,
} from './weeklyStars';
export type { WeeklyStarTask } from './weeklyStars';

export interface ExpenseItem {
  id: string;
  amount: number;
  category: string;
  date: string; // YYYY-MM-DD
  budgetMonth?: string; // YYYY-MM
  type: 'INCOME' | 'EXPENSE';
  description?: string;
  createdAt: number;
  createdBy: string;
}

export interface ExpenseBudget {
  month: string; // YYYY-MM
  amount: number;
}

export interface Depot {
  id: string;
  name: string;
  monthlyAmount: number;
  startBalance: number;
  createdAt: number;
}

export interface DepotTransaction {
  id: string;
  depotId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  createdAt: number;
  isAutomated?: boolean;
}

export interface N26Settings {
  autoBookingEnabled: boolean;
  bookingDay: number; // 1-28
  lastAutoBookingMonth?: string; // YYYY-MM
  closedYears?: number[];
}

// Packliste (Urlaub)
export interface PackCategory {
  id: string;
  name: string;
  createdAt: number;
  createdBy: string;
}

export interface PackItem {
  id: string;
  text: string;
  categoryId: string;
  quantity?: number;
  isPacked: boolean;
  packedBy?: string; // User ID (wer hat es eingepackt)
  createdAt: number;
  createdBy: string;
}

export interface PacklistData {
  categories: PackCategory[];
  items: PackItem[];
}

// Urlaubsbudget
export interface HolidayBudgetSettings {
  startDate: string; // YYYY-MM-DD
  days: number;
  dailyGoal: number; // € pro Tag
}

export interface HolidayBudgetEntry {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  note?: string;
  createdAt: number;
  createdBy: string;
}

export interface HolidayBudgetData {
  settings: HolidayBudgetSettings;
  entries: HolidayBudgetEntry[];
}

export interface GradeEntry {
  id: string;
  value: number;
  date: string; // YYYY-MM-DD
  weight: number; // 100 = voll, 50 = halbe Gewichtung
  createdAt: number;
}

export interface GradeSubject {
  id: string;
  name: string;
  grades: GradeEntry[];
}

export interface GradeChildSettings {
  isSecondarySchool: boolean;
  majorSubjectIds: string[];
}

export interface GradeArchivedYear {
  id: string;
  label: string;
  subjects: GradeSubject[];
  settings: GradeChildSettings;
  startedAt: number;
  archivedAt: number;
}

export interface GradeChildRecord {
  childId: string;
  currentSchoolYear: string;
  startedAt: number;
  subjects: GradeSubject[];
  settings: GradeChildSettings;
  archivedYears: GradeArchivedYear[];
}

export type GradeBook = Record<string, GradeChildRecord>;

/** Kategorie einer Vokabel im gemeinsamen Pool. Fehlt sie, gilt die Vokabel als normale Vokabel. */
export type VocabularyCategory = 'vocab' | 'irregular';

export interface VocabularyEntry {
  id: string;
  front: string;
  back: string;
  /** 'irregular' = unregelmäßiges Verb (Extra-Kategorie mit den drei Formen). */
  category?: VocabularyCategory;
  /** Nur unregelmäßige Verben: simple past (2. Form). */
  simplePast?: string;
  /** Nur unregelmäßige Verben: past participle (3. Form). */
  pastParticiple?: string;
}

export type VocabularyLearnMode = 'choice' | 'type' | 'audio' | 'dictation';

export interface VocabularyProgress {
  correctCount: number;
  wrongCount: number;
  streak: number;
  lastReviewedAt: number;
  nextReviewAt: number;
  /** Zuletzt verwendete Lernmethode – verhindert zweimal dieselbe Methode hintereinander. */
  lastMode?: VocabularyLearnMode;
}

export interface VocabularySet {
  id: string;
  title: string;
  languageFrom: string;
  languageTo: string;
  entries: VocabularyEntry[];
  createdAt: number;
  updatedAt?: number;
  createdBy: string;
  source?: string;
  /** Optionales Klassenarbeits- / Test-Datum (YYYY-MM-DD) für Countdown & Tagesziel. */
  examDate?: string;
  progressByUser?: Record<string, Record<string, VocabularyProgress>>;
}

export type VocabularyStore = Record<string, VocabularySet>;


// Initial Data
const INITIAL_USERS: User[] = [
  { id: 'Falko', uid: 'thOJVf4L9cd2BysM2bFOeuC14yV2', avatar: '👨', isAdmin: true, isSetupComplete: true },
  { id: 'Anja', uid: 'zaKMNvN3UFTnFRE2VT8EmioWfGk1', avatar: '👩', isSetupComplete: true },
  { id: 'Lennart', uid: 'kyWmQqGiwuRLXc0B0ZJtfWFITNB3', avatar: '👦', isSetupComplete: true, isChild: true },
];

const INITIAL_DEPOTS: Depot[] = [
  { id: '1', name: 'GEZ', startBalance: 0, monthlyAmount: 11, createdAt: Date.now() },
  { id: '2', name: 'Arag Zahn + Hund', startBalance: 308.40, monthlyAmount: 57, createdAt: Date.now() },
  { id: '3', name: 'Diverses', startBalance: -169.67, monthlyAmount: 93.5, createdAt: Date.now() },
  { id: '4', name: 'GEZ (Steuer)', startBalance: -4.96, monthlyAmount: 18.36, createdAt: Date.now() },
  { id: '5', name: 'Grundsteuer + Finanzamt', startBalance: 39.85, monthlyAmount: 129, createdAt: Date.now() },
  { id: '6', name: 'Haftpflicht', startBalance: 26.83, monthlyAmount: 6, createdAt: Date.now() },
  { id: '7', name: 'Heizkosten', startBalance: 1429.38, monthlyAmount: 150, createdAt: Date.now() },
  { id: '8', name: 'Instandhaltung', startBalance: 0, monthlyAmount: 60, createdAt: Date.now() },
  { id: '9', name: 'Internet', startBalance: 10.23, monthlyAmount: 50, createdAt: Date.now() },
  { id: '10', name: 'KFZ-Versicherungen', startBalance: 230, monthlyAmount: 75, createdAt: Date.now() },
  { id: '11', name: 'Müll', startBalance: 2, monthlyAmount: 27, createdAt: Date.now() },
  { id: '12', name: 'Rücklagen Auto', startBalance: 150, monthlyAmount: 150, createdAt: Date.now() },
  { id: '13', name: 'Schornsteinfeger', startBalance: 11.22, monthlyAmount: 20, createdAt: Date.now() },
  { id: '14', name: 'Strom', startBalance: 91.36, monthlyAmount: 120, createdAt: Date.now() },
  { id: '15', name: 'Waki + Aufbereitung', startBalance: 28, monthlyAmount: 123, createdAt: Date.now() },
  { id: '16', name: 'Wartung Heizung', startBalance: 66, monthlyAmount: 27, createdAt: Date.now() },
  { id: '17', name: 'Wasser', startBalance: 3, monthlyAmount: 95, createdAt: Date.now() },
  { id: '18', name: 'Wohngebäude/Hausrat', startBalance: 155.2, monthlyAmount: 47, createdAt: Date.now() },
];

export const DB_KEYS = {
  USERS: 'family_hub_users',
  PROFILES: 'profiles',
  BUDGET: 'family_hub_budget',
  NOTES: 'family_hub_notes',
  TASKS: 'family_hub_tasks',
  MEAL_TEMPLATES: 'family_hub_meal_templates',
  MEAL_PLAN: 'family_hub_meal_plan',
  REWARDS: 'family_hub_rewards',
  LEADERBOARD: 'family_hub_leaderboard',
  EXPENSES: 'family_hub_expenses',
  EXPENSE_BUDGETS: 'family_hub_expense_budgets',
  DEPOTS: 'family_hub_depots',
  DEPOT_TRANSACTIONS: 'family_hub_depot_transactions',
  N26_SETTINGS: 'family_hub_n26_settings',
  APP_SETTINGS: 'family_hub_settings',
  VICTRON_SETTINGS: 'family_hub_victron_settings',
  EDIARY: 'family_hub_ediary',
  CUSTOM_TAGS: 'family_hub_custom_tags',
  REMINDERS: 'family_hub_reminders',
  GRADES: 'family_hub_grades',
  PACKLIST: 'family_hub_packlist',
  HOLIDAY_BUDGET: 'family_hub_holiday_budget',
  VOCABULARY: 'family_hub_vocabulary',
  UNLOCKED_VIDEOS: 'family_hub_unlocked_videos',
  PANTRY: 'family_hub_pantry',
  SHOPPING_LISTS: 'family_hub_shopping_lists',
  SHOPPING_ITEMS: 'family_hub_shopping_items',
  PANTRY_LOG: 'family_hub_pantry_log',
  PANTRY_UNKNOWN: 'family_hub_pantry_unknown',
};

// So viele Buchungen bleiben im Verlauf; ältere werden beim Schreiben entfernt.
// (Clients laden die gesamte Datenbank, das Protokoll muss daher klein bleiben.)
export const PANTRY_LOG_LIMIT = 300;

// Vorrat und Einkaufslisten: Objekte nach ID (statt Arrays), damit jeder Eintrag einzeln
// geschrieben wird und gleichzeitige Änderungen (z. B. vom Küchenscanner) sich nicht überschreiben.
export interface PantryItem {
  id: string;
  name: string;
  emoji: string;
  category: string;
  unit: string;
  quantity: number;
  minQuantity?: number;
  location: string;
  expiryDate?: string; // YYYY-MM-DD
  barcode?: string;
  catalogId?: string;
  notes?: string;
  restockListId?: string; // Einkaufsliste für den automatischen Nachkauf (Standard: erste Liste)
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
}

// Eine Bestandsänderung (aus der App, vom Einkauf oder vom Küchenscanner).
export interface PantryLogEntry {
  id: string;
  at: number;
  pantryId?: string;
  name: string;
  emoji: string;
  unit: string;
  delta: number;
  quantityAfter: number;
  source: 'app' | 'shopping' | 'device' | 'inbox';
  userId?: string;
  deviceId?: string;
  barcode?: string;
  status?: string; // Scanner: ok, not_in_stock, unknown_product …
  note?: string;
}

// Vom Scanner gelesener Barcode ohne passenden Artikel – wartet auf Zuordnung.
export interface UnknownBarcode {
  id: string; // = Barcode (nur Ziffern)
  barcode: string;
  count: number;
  pendingQty: number; // eingelagerte Menge, die bei der Zuordnung gebucht wird
  firstSeenAt: number;
  lastSeenAt: number;
  deviceId?: string;
  name?: string; // Vorschlag aus Open Food Facts
  brand?: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  emoji: string;
  createdAt: number;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  name: string;
  emoji: string;
  category: string;
  quantity: number;
  unit: string;
  checked: boolean;
  checkedAt?: number;
  stockedQty?: number; // beim Abhaken in den Vorrat gebuchte Menge (für „Rückgängig“)
  pantryId?: string;
  catalogId?: string;
  note?: string;
  addedBy?: string;
  auto?: boolean; // automatisch wegen Mindestbestand ergänzt
  createdAt: number;
}

const DEFAULT_GRADE_SETTINGS: GradeChildSettings = {
  isSecondarySchool: false,
  majorSubjectIds: [],
};

function currentSchoolYearLabel() {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}/${String(startYear + 1).slice(-2)}`;
}

function normalizeGradeSettings(settings?: Partial<GradeChildSettings>): GradeChildSettings {
  return {
    isSecondarySchool: Boolean(settings?.isSecondarySchool),
    majorSubjectIds: Array.isArray(settings?.majorSubjectIds) ? settings.majorSubjectIds.filter(Boolean) : [],
  };
}

function normalizeGradeSubjects(subjects?: Partial<GradeSubject>[]): GradeSubject[] {
  return Array.isArray(subjects)
    ? subjects
      .filter(subject => subject && subject.name)
      .map(subject => ({
        id: subject.id || uuidv4(),
        name: subject.name || '',
        grades: Array.isArray(subject.grades) ? subject.grades.filter(Boolean) as GradeEntry[] : [],
      }))
    : [];
}

function normalizeArchivedYear(year?: Partial<GradeArchivedYear>): GradeArchivedYear | null {
  if (!year || !year.label) return null;

  return {
    id: year.id || uuidv4(),
    label: year.label,
    subjects: normalizeGradeSubjects(year.subjects),
    settings: normalizeGradeSettings(year.settings),
    startedAt: Number.isFinite(year.startedAt) ? Number(year.startedAt) : Date.now(),
    archivedAt: Number.isFinite(year.archivedAt) ? Number(year.archivedAt) : Date.now(),
  };
}

function normalizeGradeChild(childId: string, record?: Partial<GradeChildRecord>): GradeChildRecord {
  return {
    childId,
    currentSchoolYear: record?.currentSchoolYear || currentSchoolYearLabel(),
    startedAt: Number.isFinite(record?.startedAt) ? Number(record?.startedAt) : Date.now(),
    subjects: normalizeGradeSubjects(record?.subjects),
    settings: normalizeGradeSettings(record?.settings || DEFAULT_GRADE_SETTINGS),
    archivedYears: Array.isArray(record?.archivedYears)
      ? record.archivedYears
        .map(normalizeArchivedYear)
        .filter((year): year is GradeArchivedYear => year !== null)
      : [],
  };
}

function get<T>(key: string, initialValue: T): T {
  const data = localStorage.getItem(key);
  if (!data) return initialValue;
  try {
    return JSON.parse(data) as T;
  } catch (e) {
    return initialValue;
  }
}

// Generic set helper: Updates local immediately (optimistic UI) AND pushes to Firebase cloud
function set<T>(key: string, data: T): void {
  // 1. Optimistic Local Update
  localStorage.setItem(key, JSON.stringify(data));
  window.dispatchEvent(new Event('db_updated'));

  // 2. Push to Cloud — block incoming syncs until write settles
  addPending(key);
  console.log(`Syncing ${key} to Cloud...`, data);
  firebaseSet(ref(db, key), stripUndefined(data))
    .then(() => console.log(`Cloud sync success for ${key}`))
    .catch(async (e) => {
      console.error(`Firebase write error for ${key}:`, e);
      notifyWriteFailed(key);
      // Revert optimistic update — re-read actual server state
      try {
        const snap = await firebaseGet(ref(db, key));
        if (snap.exists()) {
          localStorage.setItem(key, JSON.stringify(snap.val()));
        } else {
          localStorage.removeItem(key);
        }
        window.dispatchEvent(new Event('db_updated'));
      } catch (e2) {
        console.error(`Failed to restore ${key} from server:`, e2);
      }
    })
    .finally(() => {
      removePending(key);
    });
}

// Track keys with in-flight Firebase writes to prevent incoming syncs from
// overwriting optimistic local updates. Ref-counted to handle concurrent writes
// to the same key (e.g., toggleTask transaction + getTasks migration set()).
const pendingWrites = new Map<string, number>();

// Firebase liefert Listen je nach Belegung als Array oder als Objekt mit Index-Keys.
function toList<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value.filter(Boolean) as T[];
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort((a, b) => Number(a) - Number(b))
      .map(key => (value as Record<string, T>)[key])
      .filter(Boolean);
  }
  return [];
}

// Verhindert parallele Buchungsläufe (mehrere Tabs, schnelle Refreshes).
let weeklyBookingInFlight = false;

// Im Nutzer-Datensatz steckt das Kind schon im Datensatz selbst.
type StoredWeeklyTask = Omit<WeeklyStarTask, 'childId'> & { childId?: string };

/**
 * Schreibt die Wochenaufgaben eines Kindes in dessen Nutzer-Datensatz.
 * Bewusst über `family_hub_users`: dieser Pfad ist öffentlich lesbar, damit das
 * Tablet-Dashboard die aktiven Aufgaben anzeigen kann.
 */
function writeUserWeeklyTasks(childId: string, mutator: (tasks: StoredWeeklyTask[]) => StoredWeeklyTask[]) {
  updateCollection<User>(DB_KEYS.USERS, users =>
    users.map(user => {
      if (!user || user.id !== childId) return user;
      const current: StoredWeeklyTask[] = Array.isArray(user.weeklyTasks) ? user.weeklyTasks : [];
      const next = mutator(current)
        .filter(Boolean)
        .map(task => ({ ...task, childId }));
      return { ...user, weeklyTasks: next };
    })
  );
}

/** Meldet der UI, dass ein Cloud-Schreibvorgang abgelehnt wurde. */
function notifyWriteFailed(key: string) {
  try {
    window.dispatchEvent(new CustomEvent('db_write_failed', { detail: { key } }));
  } catch {
    /* ignorieren – Hinweis ist nur Komfort */
  }
}

function addPending(key: string) {
  pendingWrites.set(key, (pendingWrites.get(key) || 0) + 1);
}
function removePending(key: string) {
  const count = pendingWrites.get(key) || 0;
  if (count <= 1) {
    pendingWrites.delete(key);
  } else {
    pendingWrites.set(key, count - 1);
  }
}

// Firebase RTDB rejects undefined / NaN / Infinity values — sanitize recursively before any write
function stripUndefined<T>(obj: T): T {
  return sanitizeFirebaseValue(obj);
}

// Atomic helper: Uses Firebase runTransaction to prevent race conditions from stale clients.
function updateCollection<T>(key: string, mutator: (currentData: T[]) => T[]): void {
  // 1. Optimistic Local Update
  const currentLocal = get<T[]>(key, []);
  const newLocal = mutator(currentLocal);
  localStorage.setItem(key, JSON.stringify(newLocal));
  window.dispatchEvent(new Event('db_updated'));

  // 2. Cloud Sync — use firebaseSet (runTransaction can hang on non-existent paths)
  addPending(key);
  console.log(`🔄 updateCollection: writing to ${key} (pendingWrites count: ${pendingWrites.get(key)})`);
  firebaseSet(ref(db, key), stripUndefined(newLocal))
    .then(() => {
      console.log(`✅ Write committed for ${key}`);
    })
    .catch(async (e) => {
      console.error(`❌ Write failed for ${key}:`, e);
      notifyWriteFailed(key);
      // Revert optimistic update — re-read actual server state
      try {
        const snap = await firebaseGet(ref(db, key));
        if (snap.exists()) {
          localStorage.setItem(key, JSON.stringify(snap.val()));
          console.log(`↩️ Reverted ${key} to server state after write failure`);
        } else {
          localStorage.removeItem(key);
          console.log(`↩️ Removed ${key} from localStorage after write failure (server empty)`);
        }
        window.dispatchEvent(new Event('db_updated'));
      } catch (e2) {
        console.error(`Failed to restore ${key} from server:`, e2);
      }
    })
    .finally(() => {
      removePending(key);
      console.log(`🔓 Released ${key} (pendingWrites count: ${pendingWrites.get(key) || 0})`);
    });
}

// --- Einträge nach ID (Vorrat, Einkaufslisten) ---------------------------------------------
function getRecords<T extends { id: string }>(key: string): T[] {
  const data = get<Record<string, T> | null>(key, null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  return Object.values(data).filter(v => v && typeof v === 'object' && typeof v.id === 'string');
}

async function restoreFromServer(key: string) {
  try {
    const snap = await firebaseGet(ref(db, key));
    if (snap.exists()) localStorage.setItem(key, JSON.stringify(snap.val()));
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event('db_updated'));
  } catch (e) {
    console.error(`Failed to restore ${key} from server:`, e);
  }
}

// Schreibt genau einen Eintrag (value = null löscht ihn) – lokal sofort, in der Cloud pro Pfad.
function setRecord<T extends { id: string }>(key: string, id: string, value: T | null): void {
  const local = get<Record<string, T>>(key, {});
  const next: Record<string, T> = local && typeof local === 'object' && !Array.isArray(local) ? { ...local } : {};
  if (value === null) delete next[id];
  else next[id] = value;
  localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event('db_updated'));

  addPending(key);
  firebaseSet(ref(db, `${key}/${id}`), value === null ? null : stripUndefined(value))
    .catch(async (e) => {
      console.error(`Firebase write error for ${key}/${id}:`, e);
      await restoreFromServer(key);
    })
    .finally(() => removePending(key));
}

// Löscht mehrere Einträge in einem atomaren Schritt.
function removeRecords(key: string, ids: string[]): void {
  if (ids.length === 0) return;
  const local = get<Record<string, unknown>>(key, {});
  const next = local && typeof local === 'object' && !Array.isArray(local) ? { ...local } : {};
  const patch: Record<string, null> = {};
  ids.forEach(id => { delete next[id]; patch[id] = null; });
  localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event('db_updated'));

  addPending(key);
  firebaseUpdate(ref(db, key), patch)
    .catch(async (e) => {
      console.error(`Firebase delete error for ${key}:`, e);
      await restoreFromServer(key);
    })
    .finally(() => removePending(key));
}

// Ändert eine Zahl atomar per Server-Increment (kein Überschreiben bei gleichzeitigen Buchungen).
// Gibt die tatsächlich angewendete Änderung zurück (nie unter 0).
function adjustQuantity(key: string, id: string, delta: number): number {
  const local = get<Record<string, { quantity?: number }>>(key, {});
  const rec = local && typeof local === 'object' ? local[id] : undefined;
  if (!rec) return 0;
  const current = Number(rec.quantity) || 0;
  const applied = Math.max(-current, delta);
  if (applied === 0) return 0;
  const now = Date.now();
  const next = { ...local, [id]: { ...rec, quantity: current + applied, updatedAt: now } };
  localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event('db_updated'));

  addPending(key);
  firebaseUpdate(ref(db, `${key}/${id}`), { quantity: increment(applied), updatedAt: now })
    .catch(async (e) => {
      console.error(`Firebase increment error for ${key}/${id}:`, e);
      await restoreFromServer(key);
    })
    .finally(() => removePending(key));
  return applied;
}

// --- Vokabeln, Rechtschreibung, Gamification & Spielhalle (pfad-basiert & serialisiert) ----
// Alle Schreibvorgänge unter `family_hub_vocabulary` laufen streng hintereinander als gezielte
// Sub-Pfad-Updates (`firebaseUpdate`), damit:
// 1) schnelle Antworten nacheinander sich nie überholen oder gegenseitig überschreiben,
// 2) andere Familienmitglieder (z. B. Spielhalle / Vokabel-Editor) nie fremde Kinderprofile
//    mit veralteten Ständen (37 -> 36) überschreiben,
// 3) ein kurzer Mobilfunk-Aussetzer automatisch einmal erneut versucht wird und keinen
//    blinden Rollback auf einen älteren Server-Stand auslöst.
let vocabWriteQueue: Promise<void> = Promise.resolve();
let vocabWriteSequence = 0;
let lastVocabReconcileSig = '';
let lastVocabReconcileAt = 0;

function enqueueVocabularyPatch(
  patch: Record<string, unknown>,
  options: { isReconcile?: boolean } = {}
): void {
  const cleanPatch = sanitizeFirebaseValue(patch);
  const patchKeys = Object.keys(cleanPatch);
  if (patchKeys.length === 0) return;

  const seq = ++vocabWriteSequence;
  addPending(DB_KEYS.VOCABULARY);

  vocabWriteQueue = vocabWriteQueue
    .catch(() => {
      /* Queue nach vorherigem Fehler stabil weiterführen */
    })
    .then(async () => {
      const targetRef = ref(db, DB_KEYS.VOCABULARY);
      const maxAttempts = options.isReconcile ? 1 : 2;
      let lastError: unknown = null;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await firebaseUpdate(targetRef, cleanPatch);
          console.log(`✅ Cloud patch committed for ${DB_KEYS.VOCABULARY} (${patchKeys.length} path(s))`);
          return;
        } catch (e) {
          lastError = e;
          if (attempt < maxAttempts) {
            console.warn(`⚠️ Retry ${attempt}/${maxAttempts - 1} for ${DB_KEYS.VOCABULARY} patch:`, e);
            await new Promise(resolve => setTimeout(resolve, 600));
          }
        }
      }

      console.error(`❌ Firebase patch error for ${DB_KEYS.VOCABULARY}:`, lastError);
      if (!options.isReconcile) {
        notifyWriteFailed(DB_KEYS.VOCABULARY);
        // Nur abgleichen, wenn inzwischen keine neueren Antworten in der Queue warten,
        // und immer anti-regressiv mergen, damit kein Fortschritt (z. B. 37 -> 36) verschwindet.
        if (seq === vocabWriteSequence) {
          try {
            const snap = await firebaseGet(targetRef);
            if (snap.exists()) {
              const localRaw = mockDb.getVocabularyRaw();
              const { merged } = mergeVocabularySnapshots(localRaw, normalizeVocabularyRaw(snap.val()));
              const currentLocal = localStorage.getItem(DB_KEYS.VOCABULARY);
              const nextLocal = JSON.stringify(merged);
              if (currentLocal !== nextLocal) {
                localStorage.setItem(DB_KEYS.VOCABULARY, nextLocal);
                window.dispatchEvent(new Event('db_updated'));
              }
            }
          } catch (e2) {
            console.error(`Failed to reconcile ${DB_KEYS.VOCABULARY} from server:`, e2);
          }
        }
      }
    })
    .finally(() => {
      removePending(DB_KEYS.VOCABULARY);
    });
}

function patchVocabulary(
  nextRaw: Record<string, unknown>,
  firebasePatch: Record<string, unknown>
): void {
  lastVocabReconcileSig = '';
  localStorage.setItem(DB_KEYS.VOCABULARY, JSON.stringify(nextRaw));
  window.dispatchEvent(new Event('db_updated'));
  enqueueVocabularyPatch(firebasePatch);
}

let isInitialized = false;
let rootUnsubscribe: (() => void) | null = null;

// Global initialization function to wire up Firebase Cloud Sync
export const initFirebase = async (force = false) => {
  if (isInitialized && !force) return;

  // Clean up old listener (handles HMR and force re-init)
  if (rootUnsubscribe) {
    console.log('🔌 Detaching old onValue listener (HMR/force reinit)');
    rootUnsubscribe();
    rootUnsubscribe = null;
  }

  isInitialized = true;

  const rootRef = ref(db, '/');

  // 1. Check if Firebase is empty. If yes, upload local data!
  try {
    const snapshot = await firebaseGet(rootRef);
    if (!snapshot.exists()) {
      console.log("Cloud DB is empty. Executing initial sync of local data to Cloud...");
      const dump = {
        [DB_KEYS.USERS]: get(DB_KEYS.USERS, INITIAL_USERS),
        [DB_KEYS.BUDGET]: get(DB_KEYS.BUDGET, []),
        [DB_KEYS.NOTES]: get(DB_KEYS.NOTES, []),
        [DB_KEYS.TASKS]: get(DB_KEYS.TASKS, []),
        [DB_KEYS.MEAL_TEMPLATES]: get(DB_KEYS.MEAL_TEMPLATES, [
          { id: '1', title: 'Pizza', emoji: '🍕', createdBy: 'Falko' },
          { id: '2', title: 'Nudeln', emoji: '🍝', createdBy: 'Falko' },
          { id: '3', title: 'Pfannkuchen', emoji: '🥞', createdBy: 'Falko' },
        ]),
        [DB_KEYS.MEAL_PLAN]: get(DB_KEYS.MEAL_PLAN, []),
        [DB_KEYS.REWARDS]: get(DB_KEYS.REWARDS, []),
        [DB_KEYS.LEADERBOARD]: get(DB_KEYS.LEADERBOARD, []),
        [DB_KEYS.EXPENSES]: get(DB_KEYS.EXPENSES, []),
        [DB_KEYS.EXPENSE_BUDGETS]: get(DB_KEYS.EXPENSE_BUDGETS, []),
        [DB_KEYS.DEPOTS]: get(DB_KEYS.DEPOTS, INITIAL_DEPOTS),
        [DB_KEYS.DEPOT_TRANSACTIONS]: get(DB_KEYS.DEPOT_TRANSACTIONS, []),
        [DB_KEYS.N26_SETTINGS]: get(DB_KEYS.N26_SETTINGS, { autoBookingEnabled: false, bookingDay: 1, closedYears: [] }),
        [DB_KEYS.UNLOCKED_VIDEOS]: get(DB_KEYS.UNLOCKED_VIDEOS, []),
        [DB_KEYS.APP_SETTINGS]: get(DB_KEYS.APP_SETTINGS, null),
        [DB_KEYS.EDIARY]: get(DB_KEYS.EDIARY, []),
        [DB_KEYS.GRADES]: get(DB_KEYS.GRADES, {}),
        [DB_KEYS.VOCABULARY]: get(DB_KEYS.VOCABULARY, {}),
      };
      await firebaseSet(rootRef, dump);
      console.log("Initial Cloud sync complete!");
    } else {
      console.log("Cloud DB exists. Connected to real-time streams.");
    }
  } catch (error) {
    console.error("Error during initial Firebase sync Check:", error);
  }

  // 2. Attach global real-time listener to sync remote changes to local cache
  console.log('🔌 Attaching onValue listener to Firebase...');
  rootUnsubscribe = onValue(rootRef, (snap) => {
    const remoteData = snap.val();
    if (remoteData) {
      const remoteKeys = Object.keys(remoteData);
      console.log('📡 onValue fired — Firebase keys:', remoteKeys.join(', '));
      let changed = false;
      Object.keys(DB_KEYS).forEach(k => {
        const key = DB_KEYS[k as keyof typeof DB_KEYS];
        // Skip keys that have an in-flight local write — prevent overwriting
        // optimistic updates before the Firebase transaction commits
        if (pendingWrites.has(key)) {
          console.log(`⏭️ onValue skip ${key} (pendingWrites count: ${pendingWrites.get(key)})`);
          return;
        }
        if (remoteData[key] !== undefined) {
          // Für Vokabeln, Rechtschreibung, Diamanten & Spielhalle: Anti-Regression-Merge,
          // damit kein veralteter Snapshot von einem anderen Gerät oder nach kurzem Verbindungsabbruch
          // den Lernfortschritt eines Kindes (z. B. Truhenzähler 37 -> 36) zurücksetzt.
          if (key === DB_KEYS.VOCABULARY) {
            const localRaw = mockDb.getVocabularyRaw();
            const remoteRaw = normalizeVocabularyRaw(remoteData[key]);
            const { merged, reconcilePatch } = mergeVocabularySnapshots(localRaw, remoteRaw);
            const currentLocal = localStorage.getItem(key);
            const newLocal = JSON.stringify(merged);
            if (currentLocal !== newLocal) {
              localStorage.setItem(key, newLocal);
              changed = true;
            }
            const reconcileKeys = Object.keys(reconcilePatch);
            if (reconcileKeys.length > 0) {
              const signature = JSON.stringify(reconcilePatch);
              const now = Date.now();
              if (signature !== lastVocabReconcileSig || now - lastVocabReconcileAt > 30_000) {
                lastVocabReconcileSig = signature;
                lastVocabReconcileAt = now;
                console.warn(
                  `🛡️ Anti-Regression: lokaler Lernstand war neuer als Cloud-Snapshot – heile Pfade:`,
                  reconcileKeys
                );
                enqueueVocabularyPatch(reconcilePatch, { isReconcile: true });
              }
            }
            return;
          }

          const currentLocal = localStorage.getItem(key);
          const newLocal = JSON.stringify(remoteData[key]);
          if (currentLocal !== newLocal) {
            // Log task state changes specifically
            if (key === DB_KEYS.TASKS) {
              const oldTasks = currentLocal ? JSON.parse(currentLocal) : [];
              const newTasks = JSON.parse(newLocal);
              const doneDelta = newTasks.filter((t: any) => t.isDone).length - oldTasks.filter((t: any) => t.isDone).length;
              console.log(`📡 onValue SYNC tasks: ${oldTasks.length}→${newTasks.length} total, done delta: ${doneDelta > 0 ? '+' : ''}${doneDelta} | pendingWrites count: ${pendingWrites.get(key) || 0}`);
            }
            // Log reminder syncs for debugging
            if (key === DB_KEYS.REMINDERS) {
              const oldReminders = currentLocal ? JSON.parse(currentLocal) : [];
              const newReminders = JSON.parse(newLocal);
              const oldCount = Array.isArray(oldReminders) ? oldReminders.length : Object.keys(oldReminders || {}).length;
              const newCount = Array.isArray(newReminders) ? newReminders.length : Object.keys(newReminders || {}).length;
              console.log(`📡 onValue SYNC reminders: ${oldCount}→${newCount} | format: ${Array.isArray(newReminders) ? 'array' : 'object'} | pendingWrites: ${pendingWrites.get(key) || 0}`);
            }
            localStorage.setItem(key, newLocal);
            changed = true;
          }
        }
      });
      // Give React a heads up that data has changed underneath it
      if (changed) {
        window.dispatchEvent(new Event('db_updated'));
      }
      // Warn if reminders key is missing from Firebase (sync will never work without it)
      if (remoteData[DB_KEYS.REMINDERS] === undefined) {
        console.warn('⚠️ family_hub_reminders NOT found in Firebase snapshot. Phone writes may not be reaching Firebase, or Firebase rules are blocking the key.');
      }
    }
  });

  // 3. One-time migration: Convert completed tasks to RewardRequests
  const migrationKey = 'migration_tasks_to_rewards_v2';
  if (!localStorage.getItem(migrationKey)) {
    console.log("Running migration: Tasks to RewardRequests...");
    const tasks = mockDb.getTasks();
    const rewards = mockDb.getRewardRequests();
    let newRewards = [...rewards];
    let changed = false;

    // We need prio points. Since we don't have settings context here,
    // we try to get them from localStorage or use defaults.
    const settingsRaw = localStorage.getItem('family_hub_settings');
    const settings = settingsRaw ? JSON.parse(settingsRaw) : { prioPoints: { 1: 5, 2: 10, 3: 20 } };
    const prioPoints = settings.prioPoints || { 1: 5, 2: 10, 3: 20 };
    const users = mockDb.getUsers();

    tasks.filter(t => t.isDone).forEach(task => {
      // Find children who should get points for this task
      const eligibleChildren = users.filter(u =>
        u.isChild && (task.assignedTo?.includes(u.id) || (task.isShared && (!task.assignedTo || task.assignedTo.length === 0)))
      );

      eligibleChildren.forEach(child => {
        const rewardId = `task-stars-${task.id}-${child.id}`;
        if (!newRewards.some(r => r.id === rewardId)) {
          newRewards.push({
            id: rewardId,
            childId: child.id,
            stars: -(prioPoints[task.priority] || 0),
            status: 'APPROVED',
            createdAt: task.completedAt || task.createdAt,
            taskId: task.id,
            description: `Erledigt: ${task.content}`
          } as RewardRequest);
          changed = true;
        }
      });
    });

    if (changed) {
      set(DB_KEYS.REWARDS, newRewards);
      console.log(`Migration complete: Created ${newRewards.length - rewards.length} reward entries.`);
    }
    localStorage.setItem(migrationKey, 'true');
  }
};


export const mockDb = {
  // Profiles (profiles/[uid])
  saveProfile: async (uid: string, profileData: Partial<User>) => {
    // 1. Save to the specific profiles/[uid] path
    const profileRef = ref(db, `${DB_KEYS.PROFILES}/${uid}`);
    await firebaseSet(profileRef, profileData);

    // 2. Also ensure it's in our main users list for legacy compatibility and easy listing
    const users = mockDb.getUsers();
    const existing = users.find(u => u.uid === uid || u.id === profileData.id);

    if (existing) {
      mockDb.updateUser({ ...existing, ...profileData, uid });
    } else {
      mockDb.addUser({
        id: profileData.id || 'Unknown',
        avatar: profileData.avatar || '❓',
        ...profileData,
        uid
      } as User);
    }
  },

  // Users (Always Shared)
  getUsers: (): User[] => {
    const data = get<User[]>(DB_KEYS.USERS, INITIAL_USERS) || [];
    // Migration: ensure UIDs are present if cloud/local state was already populated
    const needsMigration = data.some(u => u && ((u.id === 'Falko' && !u.uid) || u.id === 'Markus' || u.id === 'Sarah'));

    if (needsMigration) {
       console.log("Applying user migration to link UIDs...");
       const migrated = data.map(u => {
         if (!u) return null;
         if (u.id === 'Falko') return { ...u, uid: 'thOJVf4L9cd2BysM2bFOeuC14yV2', isAdmin: true };
         if (u.id === 'Anja' || u.id === 'Sarah') return { id: 'Anja', uid: 'zaKMNvN3UFTnFRE2VT8EmioWfGk1', avatar: u.avatar || '👩', isSetupComplete: true };
         if (u.id === 'Lennart' || u.id === 'Markus') return { id: 'Lennart', uid: 'kyWmQqGiwuRLXc0B0ZJtfWFITNB3', avatar: u.avatar || '👦', isSetupComplete: true, isChild: true };
         return u;
       }).filter(u => u && u.id !== 'Markus' && u.id !== 'Sarah' && u.id !== 'Anja' && u.id !== 'Lennart');

       // Re-add precisely mapped users to avoid duplicates during migration
       const finalUsers = [
         migrated.find(u => u && u.id === 'Falko') || INITIAL_USERS[0],
         { id: 'Anja', uid: 'zaKMNvN3UFTnFRE2VT8EmioWfGk1', avatar: '👩', isSetupComplete: true },
         { id: 'Lennart', uid: 'kyWmQqGiwuRLXc0B0ZJtfWFITNB3', avatar: '👦', isSetupComplete: true, isChild: true },
       ];

       return finalUsers;
    }

    return data;
  },
  addUser: (user: User) => {
    updateCollection<User>(DB_KEYS.USERS, users => {
      if (!users.find((u) => u.id === user.id)) {
        return [...users, user];
      }
      return users;
    });
  },
  updateUser: (updatedUser: User) => {
    updateCollection<User>(DB_KEYS.USERS, users => users.map(u => u.id === updatedUser.id ? updatedUser : u));
  },
  deleteUser: (id: string) => {
    updateCollection<User>(DB_KEYS.USERS, users => users.filter(u => u.id !== id));
  },

  // Budget (Always Shared)
  getBudgetItems: (): BudgetItem[] => get(DB_KEYS.BUDGET, []),
  addBudgetItem: (item: Omit<BudgetItem, 'id' | 'createdAt'>) => {
    const newItem: BudgetItem = {
      ...item,
      id: uuidv4(),
      createdAt: Date.now(),
    };
    updateCollection<BudgetItem>(DB_KEYS.BUDGET, items => [newItem, ...items]);
  },
  deleteBudgetItem: (id: string) => {
    updateCollection<BudgetItem>(DB_KEYS.BUDGET, items => items.filter(item => item.id !== id));
  },
  updateBudgetItem: (updatedItem: BudgetItem) => {
    updateCollection<BudgetItem>(DB_KEYS.BUDGET, items => items.map(i => i.id === updatedItem.id ? updatedItem : i));
  },

  // Notes (Shared & Private)
  getNotes: (): NoteItem[] => get(DB_KEYS.NOTES, []),
  addNote: (note: Omit<NoteItem, 'id' | 'createdAt'>) => {
    const newNote: NoteItem = {
      ...note,
      id: uuidv4(),
      createdAt: Date.now(),
    };
    updateCollection<NoteItem>(DB_KEYS.NOTES, notes => [newNote, ...notes]);
  },
  deleteNote: (id: string) => {
    updateCollection<NoteItem>(DB_KEYS.NOTES, notes => notes.filter(note => note.id !== id));
  },
  updateNote: (updatedNote: NoteItem) => {
    updateCollection<NoteItem>(DB_KEYS.NOTES, notes => notes.map(n => n.id === updatedNote.id ? updatedNote : n));
  },

  // Tasks (Shared & Private)
  getTasks: (): TaskItem[] => {
    const tasks = get<TaskItem[]>(DB_KEYS.TASKS, []);
    const now = Date.now();
    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    let changed = false;

    // Filter and Migrate
    const processed = tasks.filter(t => {
      // Auto-delete after 5 days
      if (t.isDone && t.completedAt && (now - t.completedAt) > fiveDaysMs) {
        changed = true;
        return false;
      }
      return true;
    }).map(t => {
      let updated = { ...t };
      let itemChanged = false;

      // Migration: single string assignedTo -> array
      if (t.assignedTo && typeof t.assignedTo === 'string') {
        updated.assignedTo = [t.assignedTo as any];
        itemChanged = true;
      }

      // Migration: Add completedAt to legacy done tasks
      if (t.isDone && !t.completedAt) {
        updated.completedAt = t.createdAt; // fallback to creation time
        itemChanged = true;
      }

      if (itemChanged) changed = true;
      return updated;
    });

    if (changed) {
      set(DB_KEYS.TASKS, processed);
    }
    return processed;
  },
  addTask: (task: Omit<TaskItem, 'id' | 'createdAt' | 'isDone'>) => {
    const newTask: TaskItem = {
      ...task,
      id: uuidv4(),
      createdAt: Date.now(),
      isDone: false,
    };
    updateCollection<TaskItem>(DB_KEYS.TASKS, tasks => [newTask, ...tasks]);
  },
  toggleTask: (id: string, starPoints?: number) => {
    const tasks = mockDb.getTasks();
    const users = mockDb.getUsers();

    // We get the local state to determine the toggle direction.
    // The transaction will apply this direction to whatever the server state is.
    const localTask = tasks.find(t => t.id === id);
    if (!localTask) return;

    const newIsDone = !localTask.isDone;

    console.log(`🔄 toggleTask("${localTask.content.substring(0, 30)}"): isDone ${localTask.isDone} → ${newIsDone} | pendingWrites count: ${pendingWrites.get(DB_KEYS.TASKS) || 0}`);

    updateCollection<TaskItem>(DB_KEYS.TASKS, currentTasks =>
      currentTasks.map(t => {
        if (t.id === id) {
          const updated = { ...t, isDone: newIsDone };
          if (newIsDone) {
            updated.completedAt = Date.now();
          } else {
            delete updated.completedAt; // Firebase rejects undefined — must remove the key entirely
          }
          return updated;
        }
        return t;
      })
    );

    // Handle Stars
    if (newIsDone && starPoints !== undefined) {
      const eligibleChildren = users.filter(u =>
        u.isChild && (localTask.assignedTo?.includes(u.id) || (localTask.isShared && (!localTask.assignedTo || localTask.assignedTo.length === 0)))
      );

      eligibleChildren.forEach(child => {
        mockDb.addRewardRequest({
          id: `task-stars-${localTask.id}-${child.id}`,
          childId: child.id,
          stars: -starPoints,
          status: 'APPROVED',
          taskId: localTask.id,
          description: `Erledigt: ${localTask.content}`
        });
      });
    } else if (!newIsDone) {
      // Remove stars if task is un-completed
      updateCollection<RewardRequest>(DB_KEYS.REWARDS, rewards =>
        rewards.filter(r => r.taskId !== id)
      );
    }
  },
  updateTask: (updatedTask: TaskItem) => {
    updateCollection<TaskItem>(DB_KEYS.TASKS, tasks =>
      tasks.map(t => t.id === updatedTask.id ? updatedTask : t)
    );
  },
  deleteTask: (id: string) => {
    updateCollection<TaskItem>(DB_KEYS.TASKS, tasks =>
      tasks.filter(task => task.id !== id)
    );
  },

  // Meals
  getMealTemplates: (): MealTemplate[] => get(DB_KEYS.MEAL_TEMPLATES, [
    { id: '1', title: 'Pizza', emoji: '🍕', createdBy: 'Falko' },
    { id: '2', title: 'Nudeln', emoji: '🍝', createdBy: 'Falko' },
    { id: '3', title: 'Pfannkuchen', emoji: '🥞', createdBy: 'Falko' },
  ]),
  addMealTemplate: (template: Omit<MealTemplate, 'id'>) => {
    updateCollection<MealTemplate>(DB_KEYS.MEAL_TEMPLATES, templates => [...templates, { ...template, id: uuidv4() }]);
  },
  deleteMealTemplate: (id: string) => {
    updateCollection<MealTemplate>(DB_KEYS.MEAL_TEMPLATES, templates => templates.filter(t => t.id !== id));
  },
  updateMealTemplate: (updatedTemplate: MealTemplate) => {
    updateCollection<MealTemplate>(DB_KEYS.MEAL_TEMPLATES, templates => templates.map(t => t.id === updatedTemplate.id ? updatedTemplate : t));
  },

  getMealPlanItems: (): MealPlanItem[] => get(DB_KEYS.MEAL_PLAN, []),
  addMealPlanItem: (item: Omit<MealPlanItem, 'id' | 'createdAt'>) => {
    updateCollection<MealPlanItem>(DB_KEYS.MEAL_PLAN, items => [...items, { ...item, id: uuidv4(), createdAt: Date.now() }]);
  },
  updateMealPlanItem: (updatedItem: MealPlanItem) => {
    updateCollection<MealPlanItem>(DB_KEYS.MEAL_PLAN, items => items.map(i => i.id === updatedItem.id ? updatedItem : i));
  },
  deleteMealPlanItem: (id: string) => {
    updateCollection<MealPlanItem>(DB_KEYS.MEAL_PLAN, items => items.filter(i => i.id !== id));
  },

  // Rewards
  getRewardRequests: (): RewardRequest[] => {
    const reqs = get<RewardRequest[]>(DB_KEYS.REWARDS, []);
    // Temporärer Bonus für Lennart (100 Punkte geschenkt)
    if (!reqs.some((r: RewardRequest) => r.id === 'bonus-lennart')) {
      const withBonus: RewardRequest[] = [...reqs, { id: 'bonus-lennart', childId: 'Lennart', stars: -100, status: 'APPROVED', createdAt: 0 } as RewardRequest];
      // Note: we can't use our `set` wrapper here during read, it would cause infinite loop.
      // We just return it. The initial sync will push it up if cloud is empty anyway.
      return withBonus;
    }
    return reqs;
  },
  addRewardRequest: (req: Omit<RewardRequest, 'id' | 'createdAt'> & { id?: string }) => {
    // We check duplicates inside the mutator
    updateCollection<RewardRequest>(DB_KEYS.REWARDS, rewards => {
      if (req.id && rewards.some(r => r.id === req.id)) return rewards;
      return [...rewards, {
        id: req.id || uuidv4(),
        ...req,
        createdAt: Date.now()
      } as RewardRequest];
    });
  },
  updateRewardRequest: (updatedReq: RewardRequest) => {
    updateCollection<RewardRequest>(DB_KEYS.REWARDS, rewards => rewards.map(r => r.id === updatedReq.id ? updatedReq : r));
  },

  // --- Wochen-Sterne -----------------------------------------------------
  // Die Aufgaben liegen direkt im Kind-Datensatz (family_hub_users), weil dieser
  // Pfad öffentlich lesbar ist und damit auch vom Tablet-Dashboard gelesen werden kann.
  getWeeklyStarTasks: (): WeeklyStarTask[] => flattenWeeklyTasks(mockDb.getUsers()),
  addWeeklyStarTask: (task: { childId: string; title: string; stars: number; createdBy?: string }) => {
    const title = task.title.trim();
    if (!title) return;
    const stars = Math.min(WEEKLY_STAR_MAX, Math.max(1, Math.round(task.stars)));
    writeUserWeeklyTasks(task.childId, list => [
      ...list,
      {
        id: uuidv4(),
        title,
        stars,
        active: true,
        createdAt: Date.now(),
        ...(task.createdBy ? { createdBy: task.createdBy } : {}),
      },
    ]);
  },
  updateWeeklyStarTask: (updated: WeeklyStarTask) => {
    writeUserWeeklyTasks(updated.childId, list =>
      list.map(task =>
        task.id === updated.id
          ? {
            ...task,
            title: (updated.title || '').trim() || task.title,
            stars: Math.min(WEEKLY_STAR_MAX, Math.max(1, Math.round(Number(updated.stars) || 1))),
            active: updated.active !== false,
          }
          : task
      )
    );
  },
  deleteWeeklyStarTask: (task: { id: string; childId: string }) => {
    writeUserWeeklyTasks(task.childId, list => list.filter(entry => entry.id !== task.id));
  },

  /**
   * Bucht alle aktiven Wochenaufgaben für den zuletzt erreichten Sonntag (18:00).
   * Idempotent: pro Kind und Buchungssonntag entsteht genau eine Gutschrift,
   * egal wie oft oder von welchem Gerät die Funktion läuft.
   * Aufgaben, die erst nach dem Buchungstermin angelegt wurden, zählen erst
   * beim nächsten Sonntag.
   */
  bookDueWeeklyStars: async (now: Date = new Date()): Promise<string[]> => {
    if (weeklyBookingInFlight) return [];
    const boundary = lastWeeklyStarBoundary(now);
    const weekKey = localDateKey(boundary);
    const tasks = mockDb.getWeeklyStarTasks();
    if (tasks.length === 0) return [];

    weeklyBookingInFlight = true;
    const created: string[] = [];
    try {
      const result = await runTransaction(ref(db, DB_KEYS.REWARDS), (current: unknown) => {
        const rewards = toList<RewardRequest>(current);
        const additions = planWeeklyStarBookings({
          tasks,
          existingIds: rewards.map(reward => reward.id),
          boundary,
        });
        if (additions.length === 0) return undefined; // nichts zu tun
        created.push(...additions.map(addition => addition.id));
        return [...rewards, ...additions];
      });

      if (!result.committed) created.length = 0;

      if (created.length > 0) {
        const snap = await firebaseGet(ref(db, DB_KEYS.REWARDS));
        if (snap.exists()) {
          localStorage.setItem(DB_KEYS.REWARDS, JSON.stringify(toList<RewardRequest>(snap.val())));
          window.dispatchEvent(new Event('db_updated'));
        }
        console.log(`⭐ Wochen-Sterne gebucht (${weekKey}):`, created.join(', '));
      }
    } catch (error) {
      console.error('Wochen-Sterne konnten nicht gebucht werden:', error);
      created.length = 0;
    } finally {
      weeklyBookingInFlight = false;
    }

    return created;
  },

  // Leaderboard
  getLeaderboard: (): ScoreEntry[] => get(DB_KEYS.LEADERBOARD, []),
  updateHighScore: (entry: ScoreEntry, lowerIsBetter: boolean = false) => {
    updateCollection<ScoreEntry>(DB_KEYS.LEADERBOARD, board => {
      const existing = board.find(e => e.gameId === entry.gameId && e.childId === entry.childId);
      if (!existing) {
        return [...board, entry];
      }
      const isNewHigh = lowerIsBetter ? entry.score < existing.score : entry.score > existing.score;
      if (isNewHigh) {
        return board.map(e => e.gameId === entry.gameId && e.childId === entry.childId ? entry : e);
      }
      return board;
    });
  },

  // Expenses
  getExpenses: (): ExpenseItem[] => get(DB_KEYS.EXPENSES, []),
  addExpense: (expense: Omit<ExpenseItem, 'id' | 'createdAt'>) => {
    const newExpense: ExpenseItem = {
      ...expense,
      id: uuidv4(),
      createdAt: Date.now(),
    };
    updateCollection<ExpenseItem>(DB_KEYS.EXPENSES, expenses => [...expenses, newExpense]);
  },
  deleteExpense: (id: string) => {
    updateCollection<ExpenseItem>(DB_KEYS.EXPENSES, expenses => expenses.filter(e => e.id !== id));
  },
  getExpenseBudgets: (): ExpenseBudget[] => get(DB_KEYS.EXPENSE_BUDGETS, []),
  setExpenseBudget: (budget: ExpenseBudget) => {
    updateCollection<ExpenseBudget>(DB_KEYS.EXPENSE_BUDGETS, budgets => {
      const existingIndex = budgets.findIndex(b => b.month === budget.month);
      if (existingIndex > -1) {
        const newBudgets = [...budgets];
        newBudgets[existingIndex] = budget;
        return newBudgets;
      } else {
        return [...budgets, budget];
      }
    });
  },

  // Depots
  getDepots: (): Depot[] => {
    const data = get<Depot[]>(DB_KEYS.DEPOTS, INITIAL_DEPOTS) || [];
    // Safety filtering: only return valid depot objects to prevent rendering crashes
    return data.filter(d => d && typeof d === 'object' && d.name);
  },
  addDepot: (depot: Omit<Depot, 'id' | 'createdAt'>) => {
    const newDepot: Depot = {
      ...depot,
      id: uuidv4(),
      createdAt: Date.now(),
    };
    updateCollection<Depot>(DB_KEYS.DEPOTS, depots => [...depots, newDepot]);
  },
  deleteDepot: (id: string) => {
    updateCollection<Depot>(DB_KEYS.DEPOTS, depots => depots.filter(d => d.id !== id));
    // Also cleanup transactions
    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, txs => txs.filter(t => t.depotId !== id));
  },
  updateDepot: (updatedDepot: Depot) => {
    updateCollection<Depot>(DB_KEYS.DEPOTS, depots => depots.map(d => d.id === updatedDepot.id ? updatedDepot : d));
  },
  getDepotTransactions: (depotId?: string): DepotTransaction[] => {
    const txs = get<DepotTransaction[]>(DB_KEYS.DEPOT_TRANSACTIONS, []);
    // Migration: ensure all transactions with "Sparrate" in note are treated as automated/routine
    const migratedTxs = txs.map(tx => {
      if (!tx.isAutomated && tx.note?.includes('Sparrate')) {
        return { ...tx, isAutomated: true };
      }
      return tx;
    });
    return depotId ? migratedTxs.filter(t => t.depotId === depotId) : migratedTxs;
  },
  addDepotTransaction: (tx: Omit<DepotTransaction, 'id' | 'createdAt'>) => {
    const newTx: DepotTransaction = {
      ...tx,
      id: uuidv4(),
      createdAt: Date.now(),
    };
    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, txs => [newTx, ...txs]);
  },
  deleteDepotTransaction: (id: string) => {
    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, txs => txs.filter(t => t.id !== id));
  },
  /**
   * Nimmt die zuletzt angelegte MANUELLE Buchung zurück (Auto-/Sparraten bleiben unberührt).
   * Eine Umbuchung besteht aus zwei Buchungen (Quelle + Ziel) – beide werden entfernt.
   * Gibt die entfernten Buchungen zurück (leer, wenn keine manuelle Buchung existiert).
   */
  revertLastManualBooking: (): DepotTransaction[] => {
    const txs = get<DepotTransaction[]>(DB_KEYS.DEPOT_TRANSACTIONS, []);
    const isManual = (t: DepotTransaction) => !t.isAutomated && !t.note?.includes('Sparrate');
    const manual = txs.filter(isManual);
    if (manual.length === 0) return [];

    const stamp = (t: DepotTransaction) => t.createdAt || new Date(t.date).getTime();
    const byRecency = (a: DepotTransaction, b: DepotTransaction) => stamp(b) - stamp(a);
    const last = [...manual].sort(byRecency)[0];

    const removedIds = new Set<string>([last.id]);
    if (last.note?.startsWith('Umbuchung')) {
      const partner = manual
        .filter(t => t.id !== last.id)
        .filter(t => t.date === last.date && t.note?.startsWith('Umbuchung'))
        .filter(t => Math.abs(t.amount + last.amount) < 0.005)
        .filter(t => Math.abs(stamp(t) - stamp(last)) < 10000)
        .sort(byRecency)[0];
      if (partner) removedIds.add(partner.id);
    }

    const removed = txs.filter(t => removedIds.has(t.id));
    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, all => all.filter(t => !removedIds.has(t.id)));
    return removed;
  },
  /**
   * Nimmt die zuletzt gelaufene MONATSBUCHUNG zurück – also den kompletten Lauf
   * ("Monatliche Sparrate" über alle Depots, egal ob automatisch oder manuell ausgelöst).
   * Einzige manuelle Buchungen bleiben unberührt.
   */
  revertLastMonthlyBooking: (): DepotTransaction[] => {
    const txs = get<DepotTransaction[]>(DB_KEYS.DEPOT_TRANSACTIONS, []);
    const isMonthly = (t: DepotTransaction) => !!t.isAutomated || !!t.note?.includes('Sparrate');
    const monthly = txs.filter(isMonthly);
    if (monthly.length === 0) return [];

    const stamp = (t: DepotTransaction) => t.createdAt || new Date(t.date).getTime();
    const byRecency = (a: DepotTransaction, b: DepotTransaction) => stamp(b) - stamp(a);
    const last = [...monthly].sort(byRecency)[0];
    const kind = last.note?.replace(/^Monatliche Sparrate\s*/, '') ?? '';

    // Ein Lauf entsteht in einem Durchgang: gleiches Datum, gleiche Art, gleicher Zeitstempel (±15 s)
    const batch = monthly.filter(t =>
      t.date === last.date &&
      (t.note?.replace(/^Monatliche Sparrate\s*/, '') ?? '') === kind &&
      Math.abs(stamp(t) - stamp(last)) <= 15000
    );

    const removedIds = new Set(batch.map(t => t.id));
    const removed = txs.filter(t => removedIds.has(t.id));
    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, all => all.filter(t => !removedIds.has(t.id)));
    return removed;
  },
  getN26Settings: (): N26Settings => {
    const defaults: N26Settings = { autoBookingEnabled: false, bookingDay: 1, closedYears: [] };
    return get<N26Settings>(DB_KEYS.N26_SETTINGS, defaults) || defaults;
  },
  saveN26Settings: (settings: N26Settings) => {
    set(DB_KEYS.N26_SETTINGS, settings);
  },
  executeMonthlyBookings: (date: string, isAutomated: boolean = false) => {
    const depots = mockDb.getDepots();

    const newTxs: DepotTransaction[] = depots.map(depot => ({
      id: uuidv4(),
      depotId: depot.id,
      amount: depot.monthlyAmount || 0,
      date,
      note: isAutomated ? 'Monatliche Sparrate (Auto)' : 'Monatliche Sparrate (Manuell)',
      createdAt: Date.now(),
      isAutomated: true
    })).filter(t => t.amount !== 0);

    updateCollection<DepotTransaction>(DB_KEYS.DEPOT_TRANSACTIONS, txs => [...newTxs, ...txs]);

    if (isAutomated) {
      const settings = mockDb.getN26Settings();
      mockDb.saveN26Settings({
        ...settings,
        lastAutoBookingMonth: date.substring(0, 7) // YYYY-MM
      });
    }
  },
  closeYear: (year: number) => {
    const settings = mockDb.getN26Settings();
    const closedYears = settings.closedYears || [];
    if (!closedYears.includes(year)) {
      mockDb.saveN26Settings({
        ...settings,
        closedYears: [...closedYears, year].sort((a, b) => b - a)
      });
    }
  },
  // Full backup: export all data as a JSON snapshot
  exportAllData: () => {
    const allKeys = Object.values(DB_KEYS) as string[];
    // Also include keys not in DB_KEYS
    const extraKeys = ['victron_cache'];
    const dump: Record<string, any> = {};

    allKeys.forEach(key => {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        try { dump[key] = JSON.parse(raw); } catch { dump[key] = raw; }
      }
    });
    extraKeys.forEach(key => {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        try { dump[key] = JSON.parse(raw); } catch { dump[key] = raw; }
      }
    });

    // Add export metadata
    dump['_backup_meta'] = {
      version: 2,
      createdAt: new Date().toISOString(),
      appName: 'Family Hub',
      description: 'Vollständiges Backup aller Family Hub Daten',
    };

    return dump;
  },

  // Full restore: import a complete JSON backup snapshot
  importAllData: (dump: Record<string, any>) => {
    lastVocabReconcileSig = '';
    const allKeys = Object.values(DB_KEYS) as string[];
    const extraKeys = ['victron_cache'];
    const allWritableKeys = [...allKeys, ...extraKeys];

    let restoredCount = 0;
    allWritableKeys.forEach(key => {
      if (dump[key] !== undefined) {
        localStorage.setItem(key, JSON.stringify(dump[key]));
        // Push to Firebase Cloud
        if (allKeys.includes(key)) {
          firebaseSet(ref(db, key), dump[key]).catch(e =>
            console.error(`Firebase write error for ${key}:`, e)
          );
        }
        restoredCount++;
      }
    });

    // Notify the app that data changed
    window.dispatchEvent(new Event('db_updated'));
    return restoredCount;
  },

  importFinancialData: (data: any) => {
    if (data[DB_KEYS.DEPOTS]) set(DB_KEYS.DEPOTS, data[DB_KEYS.DEPOTS]);
    if (data[DB_KEYS.DEPOT_TRANSACTIONS]) set(DB_KEYS.DEPOT_TRANSACTIONS, data[DB_KEYS.DEPOT_TRANSACTIONS]);
    if (data[DB_KEYS.N26_SETTINGS]) set(DB_KEYS.N26_SETTINGS, data[DB_KEYS.N26_SETTINGS]);
    if (data[DB_KEYS.BUDGET]) set(DB_KEYS.BUDGET, data[DB_KEYS.BUDGET]);
    if (data[DB_KEYS.EXPENSE_BUDGETS]) set(DB_KEYS.EXPENSE_BUDGETS, data[DB_KEYS.EXPENSE_BUDGETS]);
    if (data[DB_KEYS.EXPENSES]) set(DB_KEYS.EXPENSES, data[DB_KEYS.EXPENSES]);
    if (data[DB_KEYS.APP_SETTINGS]) set(DB_KEYS.APP_SETTINGS, data[DB_KEYS.APP_SETTINGS]);
  },
  getAppSettings: (): any => {
    return get(DB_KEYS.APP_SETTINGS, null);
  },
  saveAppSettings: (settings: any) => {
    set(DB_KEYS.APP_SETTINGS, settings);
  },
  getVictronSettings: (): any => {
    return get(DB_KEYS.VICTRON_SETTINGS, { vrmId: '', instance: '290', portalId: '' });
  },
  saveVictronSettings: (settings: any) => {
    set(DB_KEYS.VICTRON_SETTINGS, settings);
  },

  // Packliste (Urlaub)
  getPacklist: (): PacklistData => {
    const data: any = get(DB_KEYS.PACKLIST, null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { categories: [], items: [] };
    }
    return {
      categories: Array.isArray(data.categories) ? data.categories : [],
      items: Array.isArray(data.items) ? data.items : [],
    };
  },
  savePacklist: (data: PacklistData) => {
    set(DB_KEYS.PACKLIST, data);
  },

  // Vorrat
  getPantry: (): PantryItem[] => getRecords<PantryItem>(DB_KEYS.PANTRY).filter(p => p.name),
  savePantryItem: (item: PantryItem) => setRecord(DB_KEYS.PANTRY, item.id, { ...item, updatedAt: Date.now() }),
  deletePantryItem: (id: string) => setRecord<PantryItem>(DB_KEYS.PANTRY, id, null),
  adjustPantryQuantity: (id: string, delta: number): number => adjustQuantity(DB_KEYS.PANTRY, id, delta),

  // Einkaufslisten
  getShoppingLists: (): ShoppingList[] =>
    getRecords<ShoppingList>(DB_KEYS.SHOPPING_LISTS).filter(l => l.name).sort((a, b) => a.createdAt - b.createdAt),
  saveShoppingList: (list: ShoppingList) => setRecord(DB_KEYS.SHOPPING_LISTS, list.id, list),
  deleteShoppingList: (id: string) => {
    const itemIds = getRecords<ShoppingItem>(DB_KEYS.SHOPPING_ITEMS).filter(i => i.listId === id).map(i => i.id);
    removeRecords(DB_KEYS.SHOPPING_ITEMS, itemIds);
    setRecord<ShoppingList>(DB_KEYS.SHOPPING_LISTS, id, null);
  },
  getShoppingItems: (): ShoppingItem[] =>
    getRecords<ShoppingItem>(DB_KEYS.SHOPPING_ITEMS).filter(i => i.name && i.listId),
  saveShoppingItem: (item: ShoppingItem) => setRecord(DB_KEYS.SHOPPING_ITEMS, item.id, item),
  deleteShoppingItems: (ids: string[]) => removeRecords(DB_KEYS.SHOPPING_ITEMS, ids),

  // Verlauf der Bestandsbuchungen (begrenzt auf PANTRY_LOG_LIMIT)
  getPantryLog: (): PantryLogEntry[] =>
    getRecords<PantryLogEntry>(DB_KEYS.PANTRY_LOG).filter(e => e.at).sort((a, b) => b.at - a.at),
  addPantryLog: (entry: PantryLogEntry) => {
    setRecord(DB_KEYS.PANTRY_LOG, entry.id, entry);
    const all = getRecords<PantryLogEntry>(DB_KEYS.PANTRY_LOG).sort((a, b) => b.at - a.at);
    if (all.length > PANTRY_LOG_LIMIT) {
      removeRecords(DB_KEYS.PANTRY_LOG, all.slice(PANTRY_LOG_LIMIT).map(e => e.id));
    }
  },

  // Unbekannte Barcodes vom Küchenscanner
  getUnknownBarcodes: (): UnknownBarcode[] =>
    getRecords<UnknownBarcode>(DB_KEYS.PANTRY_UNKNOWN).sort((a, b) => b.lastSeenAt - a.lastSeenAt),
  saveUnknownBarcode: (entry: UnknownBarcode) => setRecord(DB_KEYS.PANTRY_UNKNOWN, entry.id, entry),
  deleteUnknownBarcode: (id: string) => setRecord<UnknownBarcode>(DB_KEYS.PANTRY_UNKNOWN, id, null),

  // Urlaubsbudget
  getHolidayBudget: (): HolidayBudgetData => {
    const data: any = get(DB_KEYS.HOLIDAY_BUDGET, null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { settings: { startDate: '', days: 0, dailyGoal: 0 }, entries: [] };
    }
    const s = data.settings && typeof data.settings === 'object' ? data.settings : {};
    return {
      settings: {
        startDate: typeof s.startDate === 'string' ? s.startDate : '',
        days: Number.isFinite(Number(s.days)) ? Number(s.days) : 0,
        dailyGoal: Number.isFinite(Number(s.dailyGoal)) ? Number(s.dailyGoal) : 0,
      },
      entries: Array.isArray(data.entries) ? data.entries.filter((e: any) => e && e.id && e.date && Number.isFinite(Number(e.amount))) : [],
    };
  },
  saveHolidayBudget: (data: HolidayBudgetData) => {
    set(DB_KEYS.HOLIDAY_BUDGET, data);
  },

  // Grades
  getGradeBook: (): GradeBook => {
    const data = get<GradeBook>(DB_KEYS.GRADES, {});
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  },
  getGradeChild: (childId: string): GradeChildRecord => {
    const book = mockDb.getGradeBook();
    return normalizeGradeChild(childId, book[childId]);
  },
  saveGradeChild: (record: GradeChildRecord) => {
    const book = mockDb.getGradeBook();
    const normalized = normalizeGradeChild(record.childId, record);
    set(DB_KEYS.GRADES, { ...book, [record.childId]: normalized });
  },

  // Shared vocabulary pool, per-user spaced-repetition progress & child gamification
  getVocabularyRaw: (): Record<string, unknown> => {
    const data = get<Record<string, unknown> | VocabularySet[]>(DB_KEYS.VOCABULARY, {});
    return normalizeVocabularyRaw(data);
  },
  getVocabularyStore: (): VocabularyStore => {
    const raw = mockDb.getVocabularyRaw();
    return Object.fromEntries(
      Object.entries(raw)
        .filter(([id, item]) => id !== VOCAB_GAMIFICATION_KEY && id !== SPELLING_STORE_KEY && id !== ARCADE_STORE_KEY && Boolean(item) && typeof item === 'object')
        .map(([id, item]) => {
          const s = item as VocabularySet;
          return [
            id,
            { ...s, id: s.id || id, entries: Array.isArray(s.entries) ? s.entries.filter(Boolean) : [] },
          ];
        })
    );
  },
  getVocabularySets: (): VocabularySet[] => Object.values(mockDb.getVocabularyStore())
    .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)),
  getVocabularyPool: (): VocabularySet => consolidateVocabularyPool(mockDb.getVocabularySets()),
  saveVocabularyPool: (pool: VocabularySet) => {
    const raw = mockDb.getVocabularyRaw();
    const savedPool: VocabularySet = {
      ...pool,
      id: VOCAB_POOL_ID,
      title: 'Vokabel-Pool',
      updatedAt: Date.now(),
    };
    const nextStore: Record<string, unknown> = {
      [VOCAB_POOL_ID]: savedPool,
    };
    if (raw[VOCAB_GAMIFICATION_KEY]) {
      nextStore[VOCAB_GAMIFICATION_KEY] = raw[VOCAB_GAMIFICATION_KEY];
    }
    if (raw[SPELLING_STORE_KEY]) {
      nextStore[SPELLING_STORE_KEY] = raw[SPELLING_STORE_KEY];
    }
    if (raw[ARCADE_STORE_KEY]) {
      nextStore[ARCADE_STORE_KEY] = raw[ARCADE_STORE_KEY];
    }
    const patch: Record<string, unknown> = {
      [VOCAB_POOL_ID]: savedPool,
    };
    for (const legacyId of Object.keys(raw)) {
      if (
        legacyId !== VOCAB_POOL_ID &&
        legacyId !== VOCAB_GAMIFICATION_KEY &&
        legacyId !== SPELLING_STORE_KEY &&
        legacyId !== ARCADE_STORE_KEY &&
        isSafeRtdbKeySegment(legacyId)
      ) {
        patch[legacyId] = null;
      }
    }
    patchVocabulary(nextStore, patch);
  },
  saveVocabularySet: (vocabularySet: VocabularySet) => {
    const raw = mockDb.getVocabularyRaw();
    const updatedSet: VocabularySet = { ...vocabularySet, updatedAt: Date.now() };
    const nextRaw: Record<string, unknown> = {
      ...raw,
      [vocabularySet.id]: updatedSet,
    };
    if (isSafeRtdbKeySegment(vocabularySet.id)) {
      patchVocabulary(nextRaw, { [vocabularySet.id]: updatedSet });
    } else {
      set(DB_KEYS.VOCABULARY, nextRaw);
    }
  },
  deleteVocabularySet: (id: string) => {
    const raw = mockDb.getVocabularyRaw();
    if (!raw[id]) return;
    delete raw[id];
    if (isSafeRtdbKeySegment(id)) {
      patchVocabulary(raw, { [id]: null });
    } else {
      set(DB_KEYS.VOCABULARY, raw);
    }
  },
  getVocabGamification: (): VocabGamificationState => {
    const raw = mockDb.getVocabularyRaw();
    return normalizeGamificationState(raw[VOCAB_GAMIFICATION_KEY] as Partial<VocabGamificationState> | undefined);
  },
  saveVocabGamification: (gamification: VocabGamificationState) => {
    const raw = mockDb.getVocabularyRaw();
    patchVocabulary(
      { ...raw, [VOCAB_GAMIFICATION_KEY]: gamification },
      { [VOCAB_GAMIFICATION_KEY]: gamification }
    );
  },
  saveVocabGamificationSettings: (settings: VocabGamificationSettings) => {
    const raw = mockDb.getVocabularyRaw();
    const current = mockDb.getVocabGamification();
    const nextSettings = normalizeGamificationSettings(settings);
    const nextGam: VocabGamificationState = {
      ...current,
      settings: nextSettings,
    };
    patchVocabulary(
      { ...raw, [VOCAB_GAMIFICATION_KEY]: nextGam },
      { [`${VOCAB_GAMIFICATION_KEY}/settings`]: nextSettings }
    );
  },
  claimVocabChest: (userId: string, chestId: string) => {
    const raw = mockDb.getVocabularyRaw();
    const current = mockDb.getVocabGamification();
    const profile = normalizeChildProfile(userId, current.profilesByUser[userId]);
    const claimed = claimPendingChest(profile, chestId);
    if (!claimed.chest) return claimed;
    const nextGam: VocabGamificationState = {
      ...current,
      profilesByUser: {
        ...current.profilesByUser,
        [userId]: claimed.profile,
      },
    };
    patchVocabulary(
      { ...raw, [VOCAB_GAMIFICATION_KEY]: nextGam },
      isSafeRtdbKeySegment(userId)
        ? { [`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${userId}`]: claimed.profile }
        : { [VOCAB_GAMIFICATION_KEY]: nextGam }
    );
    return claimed;
  },
  requestVocabDiamondExchange: (params: {
    userId: string;
    userName: string;
    diamonds: number;
    rewardLabel: string;
    starsReward?: number;
    note?: string;
  }): VocabDiamondExchangeRequest => {
    const raw = mockDb.getVocabularyRaw();
    const current = mockDb.getVocabGamification();
    const { state, request } = createExchangeRequest({ state: current, ...params });
    patchVocabulary(
      { ...raw, [VOCAB_GAMIFICATION_KEY]: state },
      { [`${VOCAB_GAMIFICATION_KEY}/exchangeRequests`]: state.exchangeRequests }
    );
    return request;
  },
  resolveVocabDiamondExchange: (
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    resolvedBy: string
  ) => {
    const raw = mockDb.getVocabularyRaw();
    const current = mockDb.getVocabGamification();
    const target = current.exchangeRequests.find(r => r.id === requestId);
    const next = resolveExchangeRequest({ state: current, requestId, decision, resolvedBy });

    const shouldUpdateProfile = decision === 'APPROVED' && Boolean(target && target.status === 'PENDING');
    let patch: Record<string, unknown>;
    if (shouldUpdateProfile && target) {
      if (isSafeRtdbKeySegment(target.userId)) {
        patch = {
          [`${VOCAB_GAMIFICATION_KEY}/exchangeRequests`]: next.exchangeRequests,
          [`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${target.userId}`]: next.profilesByUser[target.userId],
        };
      } else {
        patch = { [VOCAB_GAMIFICATION_KEY]: next };
      }
    } else {
      patch = { [`${VOCAB_GAMIFICATION_KEY}/exchangeRequests`]: next.exchangeRequests };
    }
    patchVocabulary({ ...raw, [VOCAB_GAMIFICATION_KEY]: next }, patch);

    // Falls der Wunsch-Tausch Sterne vergibt, diese automatisch aufs Sternekonto buchen!
    if (decision === 'APPROVED' && target && target.status === 'PENDING' && (target.starsReward || 0) > 0) {
      mockDb.addRewardRequest({
        id: `vocab-diamond-stars-${target.id}`,
        childId: target.userId,
        stars: -(target.starsReward || 0),
        status: 'APPROVED',
        description: `Vokabel-Diamanten getauscht (${target.diamonds} 💎 → ${target.starsReward} ⭐ · ${target.rewardLabel})`,
      });
    }
  },
  recordPoolVocabularyAnswer: (
    userId: string,
    entryId: string,
    correct: boolean,
    mode?: VocabularyLearnMode,
    options?: { countForGamification?: boolean }
  ): AnswerGamificationOutcome | null => {
    const rawBefore = mockDb.getVocabularyRaw();
    const pool = mockDb.getVocabularyPool();
    if (!pool.entries.some(entry => entry.id === entryId)) return null;

    const previous = pool.progressByUser?.[userId]?.[entryId];
    const wasHardOrNew = !previous || (previous.wrongCount > 0 && previous.streak < 2);
    const now = Date.now();
    const streak = correct ? (previous?.streak || 0) + 1 : 0;
    const intervalDays = [1, 3, 7, 14][Math.min(Math.max(streak - 1, 0), 3)];
    const progress: VocabularyProgress = {
      correctCount: (previous?.correctCount || 0) + (correct ? 1 : 0),
      wrongCount: (previous?.wrongCount || 0) + (correct ? 0 : 1),
      streak,
      lastReviewedAt: now,
      nextReviewAt: now + (correct ? intervalDays * 24 * 60 * 60 * 1000 : 10 * 60 * 1000),
      lastMode: mode || previous?.lastMode,
    };

    const updatedPool: VocabularySet = {
      ...pool,
      id: VOCAB_POOL_ID,
      title: 'Vokabel-Pool',
      updatedAt: now,
      progressByUser: {
        ...(pool.progressByUser || {}),
        [userId]: {
          ...(pool.progressByUser?.[userId] || {}),
          [entryId]: progress,
        },
      },
    };

    const currentGam = mockDb.getVocabGamification();
    let outcome: AnswerGamificationOutcome | null = null;
    let nextGam = currentGam;

    if (options?.countForGamification !== false) {
      const profile: VocabChildGamification = normalizeChildProfile(userId, currentGam.profilesByUser[userId]);
      outcome = recordGamificationAnswer({
        profile,
        settings: currentGam.settings,
        entryId,
        correct,
        wasHardOrNew,
        mode,
      });
      nextGam = {
        ...currentGam,
        profilesByUser: {
          ...currentGam.profilesByUser,
          [userId]: outcome.profile,
        },
      };
    }

    const legacySetIds = Object.keys(rawBefore).filter(
      id =>
        id !== VOCAB_POOL_ID &&
        id !== VOCAB_GAMIFICATION_KEY &&
        id !== SPELLING_STORE_KEY &&
        id !== ARCADE_STORE_KEY
    );
    const existingPool = rawBefore[VOCAB_POOL_ID] as Partial<VocabularySet> | undefined;
    const poolAlreadyHasEntry = Boolean(
      existingPool &&
      Array.isArray(existingPool.entries) &&
      existingPool.entries.some(e => e && e.id === entryId)
    );

    const nextStore: Record<string, unknown> = {
      [VOCAB_POOL_ID]: updatedPool,
      [VOCAB_GAMIFICATION_KEY]: nextGam,
    };
    if (rawBefore[SPELLING_STORE_KEY]) {
      nextStore[SPELLING_STORE_KEY] = rawBefore[SPELLING_STORE_KEY];
    }
    if (rawBefore[ARCADE_STORE_KEY]) {
      nextStore[ARCADE_STORE_KEY] = rawBefore[ARCADE_STORE_KEY];
    }

    const patch: Record<string, unknown> = {};
    if (poolAlreadyHasEntry && legacySetIds.length === 0 && isSafeRtdbKeySegment(userId) && isSafeRtdbKeySegment(entryId)) {
      patch[`${VOCAB_POOL_ID}/progressByUser/${userId}/${entryId}`] = progress;
      patch[`${VOCAB_POOL_ID}/updatedAt`] = now;
    } else {
      patch[VOCAB_POOL_ID] = updatedPool;
      for (const legacyId of legacySetIds) {
        if (isSafeRtdbKeySegment(legacyId)) {
          patch[legacyId] = null;
        }
      }
    }

    if (outcome) {
      if (isSafeRtdbKeySegment(userId)) {
        patch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${userId}`] = outcome.profile;
      } else {
        patch[VOCAB_GAMIFICATION_KEY] = nextGam;
      }
    }

    patchVocabulary(nextStore, patch);

    return outcome;
  },
  // Deutsche Rechtschreibung (3. Klasse · Jagd nach dem Wort-Thron)
  // Pro Kind isolierter Fortschritt unter __spelling_v1, gemeinsames Diamanten-/Level-Konto unter __gamification
  getSpellingStore: (): SpellingStoreState => {
    const raw = mockDb.getVocabularyRaw();
    return normalizeSpellingStore(raw[SPELLING_STORE_KEY] as Partial<SpellingStoreState> | undefined);
  },
  saveSpellingCustomWords: (customWords: CustomSpellingWord[]) => {
    const raw = mockDb.getVocabularyRaw();
    const current = normalizeSpellingStore(raw[SPELLING_STORE_KEY] as Partial<SpellingStoreState> | undefined);
    patchVocabulary(
      {
        ...raw,
        [SPELLING_STORE_KEY]: {
          ...current,
          customWords,
        },
      },
      { [`${SPELLING_STORE_KEY}/customWords`]: customWords }
    );
  },
  recordSpellingAnswer: (
    userId: string,
    taskId: string,
    correct: boolean,
    kind: SpellingTaskKind
  ): AnswerGamificationOutcome => {
    const raw = mockDb.getVocabularyRaw();
    const currentSpelling = normalizeSpellingStore(raw[SPELLING_STORE_KEY] as Partial<SpellingStoreState> | undefined);
    const previous = currentSpelling.progressByUser[userId]?.[taskId];
    const wasHardOrNew = !previous || (previous.wrongCount > 0 && previous.streak < 2);
    const now = Date.now();
    const streak = correct ? (previous?.streak || 0) + 1 : 0;
    const intervalDays = [1, 3, 7, 14][Math.min(Math.max(streak - 1, 0), 3)];
    const gamMode = spellingKindToGamificationMode(kind);

    const updatedProgress: VocabularyProgress = {
      correctCount: (previous?.correctCount || 0) + (correct ? 1 : 0),
      wrongCount: (previous?.wrongCount || 0) + (correct ? 0 : 1),
      streak,
      lastReviewedAt: now,
      nextReviewAt: now + (correct ? intervalDays * 24 * 60 * 60 * 1000 : 10 * 60 * 1000),
      lastMode: gamMode,
    };

    const nextSpelling: SpellingStoreState = {
      ...currentSpelling,
      progressByUser: {
        ...currentSpelling.progressByUser,
        [userId]: {
          ...(currentSpelling.progressByUser[userId] || {}),
          [taskId]: updatedProgress,
        },
      },
    };

    const currentGam = mockDb.getVocabGamification();
    const profile: VocabChildGamification = normalizeChildProfile(userId, currentGam.profilesByUser[userId]);
    const outcome = recordGamificationAnswer({
      profile,
      settings: currentGam.settings,
      entryId: `spell_${taskId}`,
      correct,
      wasHardOrNew,
      mode: gamMode,
    });

    const nextGam: VocabGamificationState = {
      ...currentGam,
      profilesByUser: {
        ...currentGam.profilesByUser,
        [userId]: outcome.profile,
      },
    };

    const patch: Record<string, unknown> = {};
    if (isSafeRtdbKeySegment(userId)) {
      patch[`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${userId}`] = outcome.profile;
      if (isSafeRtdbKeySegment(taskId)) {
        patch[`${SPELLING_STORE_KEY}/progressByUser/${userId}/${taskId}`] = updatedProgress;
      } else {
        patch[`${SPELLING_STORE_KEY}/progressByUser/${userId}`] = nextSpelling.progressByUser[userId];
      }
    } else {
      patch[VOCAB_GAMIFICATION_KEY] = nextGam;
      patch[SPELLING_STORE_KEY] = nextSpelling;
    }

    patchVocabulary(
      {
        ...raw,
        [VOCAB_GAMIFICATION_KEY]: nextGam,
        [SPELLING_STORE_KEY]: nextSpelling,
      },
      patch
    );

    return outcome;
  },
  // Diamanten-Spielhalle (5 Deluxe Mini-Games · Familien-Highscores & Runden-Bezahlung in Diamanten)
  getArcadeStore: (): ArcadeStoreState => {
    const raw = mockDb.getVocabularyRaw();
    return normalizeArcadeStore(raw[ARCADE_STORE_KEY] as Partial<ArcadeStoreState> | undefined);
  },
  startArcadeRound: (userId: string, gameTitle: string, isAdult = false): { spent: number } => {
    if (isAdult) {
      return { spent: 0 };
    }
    const raw = mockDb.getVocabularyRaw();
    const current = mockDb.getVocabGamification();
    const { state, spent } = spendDiamondsForArcadeRound({
      state: current,
      userId,
      gameTitle,
      isAdult,
    });
    if (spent > 0) {
      patchVocabulary(
        { ...raw, [VOCAB_GAMIFICATION_KEY]: state },
        isSafeRtdbKeySegment(userId)
          ? { [`${VOCAB_GAMIFICATION_KEY}/profilesByUser/${userId}`]: state.profilesByUser[userId] }
          : { [VOCAB_GAMIFICATION_KEY]: state }
      );
    }
    return { spent };
  },
  recordArcadeScore: (userId: string, gameId: ArcadeGameId, score: number) => {
    const raw = mockDb.getVocabularyRaw();
    const current = normalizeArcadeStore(raw[ARCADE_STORE_KEY] as Partial<ArcadeStoreState> | undefined);
    const result = recordArcadeScoreInStore({ store: current, gameId, userId, score });
    const entry = result.store.scoresByGame[gameId][userId];
    patchVocabulary(
      {
        ...raw,
        [ARCADE_STORE_KEY]: result.store,
      },
      isSafeRtdbKeySegment(userId)
        ? { [`${ARCADE_STORE_KEY}/scoresByGame/${gameId}/${userId}`]: entry }
        : { [ARCADE_STORE_KEY]: result.store }
    );
    return result;
  },
  recordVocabularyAnswer: (setId: string, userId: string, entryId: string, correct: boolean, mode?: VocabularyLearnMode) => {
    if (setId === VOCAB_POOL_ID) {
      mockDb.recordPoolVocabularyAnswer(userId, entryId, correct, mode);
      return;
    }
    const store = mockDb.getVocabularyStore();
    const vocabularySet = store[setId];
    if (!vocabularySet || !vocabularySet.entries.some(entry => entry.id === entryId)) return;

    const previous = vocabularySet.progressByUser?.[userId]?.[entryId];
    const now = Date.now();
    const streak = correct ? (previous?.streak || 0) + 1 : 0;
    const intervalDays = [1, 3, 7, 14][Math.min(Math.max(streak - 1, 0), 3)];
    const progress: VocabularyProgress = {
      correctCount: (previous?.correctCount || 0) + (correct ? 1 : 0),
      wrongCount: (previous?.wrongCount || 0) + (correct ? 0 : 1),
      streak,
      lastReviewedAt: now,
      nextReviewAt: now + (correct ? intervalDays * 24 * 60 * 60 * 1000 : 10 * 60 * 1000),
      lastMode: mode || previous?.lastMode,
    };

    const raw = mockDb.getVocabularyRaw();
    raw[setId] = {
      ...vocabularySet,
      updatedAt: now,
      progressByUser: {
        ...(vocabularySet.progressByUser || {}),
        [userId]: {
          ...(vocabularySet.progressByUser?.[userId] || {}),
          [entryId]: progress,
        },
      },
    };
    if (isSafeRtdbKeySegment(setId) && isSafeRtdbKeySegment(userId) && isSafeRtdbKeySegment(entryId)) {
      patchVocabulary(raw, {
        [`${setId}/progressByUser/${userId}/${entryId}`]: progress,
        [`${setId}/updatedAt`]: now,
      });
    } else if (isSafeRtdbKeySegment(setId)) {
      patchVocabulary(raw, { [setId]: raw[setId] });
    } else {
      set(DB_KEYS.VOCABULARY, raw);
    }
  },
};

// HMR safety: re-attach Firebase listener with fresh DB_KEYS on hot reload
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    console.log('🔥 HMR: mockDb.ts updated, re-initializing Firebase listener...');
    initFirebase(true);
  });
}
