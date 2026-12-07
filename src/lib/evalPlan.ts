import type { StudyMode } from '@/types/vocab';

// Plan de révision « Préparer une éval » : une date de contrôle par set, stockée sur l'appareil.
export interface EvalPlan {
  date: string; // YYYY-MM-DD (jour du contrôle, heure locale)
  doneDates: string[]; // jours où la séance a été faite
}

export interface EvalSession {
  /** Jours restants avant le contrôle (0 = aujourd'hui). */
  daysLeft: number;
  date: string;
  mode: StudyMode;
  title: string;
  hint: string;
}

const key = (setId: string) => `nanimemo_eval_${setId}`;

export function toDateStr(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function parse(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysUntil(dateStr: string, now = new Date()): number {
  const a = parse(toDateStr(now));
  const b = parse(dateStr);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function loadEvalPlan(setId: string): EvalPlan | null {
  try {
    const raw = localStorage.getItem(key(setId));
    if (!raw) return null;
    const p = JSON.parse(raw) as EvalPlan;
    return typeof p.date === 'string' ? { date: p.date, doneDates: Array.isArray(p.doneDates) ? p.doneDates : [] } : null;
  } catch {
    return null;
  }
}

export function saveEvalPlan(setId: string, plan: EvalPlan): void {
  localStorage.setItem(key(setId), JSON.stringify(plan));
}

export function clearEvalPlan(setId: string): void {
  localStorage.removeItem(key(setId));
}

/** Message de départ selon le délai, comme un coach qui s'adapte. */
export function countdownMessage(daysLeft: number): string {
  if (daysLeft < 0) return 'Ce contrôle est passé.';
  if (daysLeft === 0) return "C'est aujourd'hui ! Une dernière relecture et c'est bon.";
  if (daysLeft === 1) return "C'est demain. Une séance ciblée et tu seras prêt.";
  if (daysLeft <= 3) return `On a ${daysLeft} jours. Court et efficace.`;
  if (daysLeft <= 7) return `On a ${daysLeft} jours : une séance par jour suffit.`;
  return `On a ${daysLeft} jours : tu peux y aller tranquillement.`;
}

/** Ce qu'il faut faire quand il reste `daysLeft` jours. */
export function sessionFor(daysLeft: number, date: string): EvalSession {
  if (daysLeft === 0)
    return { daysLeft, date, mode: 'cards', title: 'Relecture éclair', hint: 'Passe les cartes une dernière fois, sans stress.' };
  if (daysLeft === 1)
    return { daysLeft, date, mode: 'test', title: 'Test blanc', hint: 'Fais le Test comme le jour J pour repérer ce qui reste fragile.' };
  if (daysLeft === 2)
    return { daysLeft, date, mode: 'coach', title: 'Quiz surprise avec le coach', hint: 'Le coach te pose des questions que tu n’as jamais vues.' };
  if (daysLeft === 3)
    return { daysLeft, date, mode: 'errors', title: 'Rattraper mes erreurs', hint: 'Retravaille les termes que tu rates le plus.' };
  if (daysLeft % 2 === 1)
    return { daysLeft, date, mode: 'cards', title: 'Découvrir et relire', hint: 'Parcours les cartes et note-les honnêtement.' };
  return { daysLeft, date, mode: 'learn', title: 'Apprendre', hint: 'Le mode Apprendre cible d’abord les termes que tu rates.' };
}

/** Toutes les séances du plan, d'aujourd'hui (ou du jour de création) jusqu'au jour J. */
export function buildPlan(date: string, now = new Date()): EvalSession[] {
  const left = daysUntil(date, now);
  const out: EvalSession[] = [];
  for (let d = Math.max(left, 0); d >= 0; d--) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (left - d));
    out.push(sessionFor(d, toDateStr(day)));
  }
  return out.length > 14 ? out.slice(-14) : out;
}

export function formatDateFr(dateStr: string): string {
  return parse(dateStr).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
