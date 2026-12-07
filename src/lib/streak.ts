// Série (jours d'étude d'affilée) et XP/niveau, stockés sur l'appareil.
const KEY = 'nanimemo_activity';

interface Activity {
  days: string[]; // jours d'étude (YYYY-MM-DD, heure locale), triés
  xp: number;
}

function dayStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function load(): Activity {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { days: [], xp: 0 };
    const a = JSON.parse(raw) as Activity;
    return { days: Array.isArray(a.days) ? a.days : [], xp: Number(a.xp) || 0 };
  } catch {
    return { days: [], xp: 0 };
  }
}

/** À appeler à chaque réponse : +2 XP si juste, +1 sinon ; compte le jour d'étude. */
export function recordAnswer(correct: boolean): void {
  try {
    const a = load();
    const today = dayStr(new Date());
    if (!a.days.includes(today)) a.days = [...a.days, today].slice(-400);
    a.xp += correct ? 2 : 1;
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    // localStorage indisponible : pas de série, sans conséquence
  }
}

export interface StreakInfo {
  streak: number;
  studiedToday: boolean;
  level: number;
  xpInLevel: number;
  xpForNext: number;
}

export function getStreakInfo(now = new Date()): StreakInfo {
  const { days, xp } = load();
  const set = new Set(days);
  const today = dayStr(now);
  const studiedToday = set.has(today);
  // La série continue si on a étudié aujourd'hui OU hier (on a encore la journée pour la prolonger).
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!studiedToday) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(dayStr(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  let level = 1;
  let need = 30;
  let rest = xp;
  while (rest >= need) {
    rest -= need;
    level++;
    need += 10;
  }
  return { streak, studiedToday, level, xpInLevel: rest, xpForNext: need };
}
