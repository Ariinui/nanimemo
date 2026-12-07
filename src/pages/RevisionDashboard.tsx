import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CalendarClock, CheckCircle2, Clock3, LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SetIcon from '@/components/set/SetIcon';
import { fetchCards, fetchProgress, fetchSets } from '@/lib/vocabApi';
import type { VocabCard, VocabProgress, VocabSet } from '@/types/vocab';

interface RevisionDashboardProps {
  userId: string;
  onBack: () => void;
  onOpenSet: (set: VocabSet, dueCardIds: string[]) => void;
}

interface SetSummary {
  set: VocabSet;
  total: number;
  due: number;
  newCards: number;
  mastered: number;
  nextReviewAt: number | null;
  dueCardIds: string[];
}

const INTERVAL_DAYS: Record<number, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };
const DAY_MS = 24 * 60 * 60 * 1000;

function reviewAt(progress: VocabProgress): number {
  const interval = INTERVAL_DAYS[progress.box] ?? 0;
  return Date.parse(progress.last_seen_at) + interval * DAY_MS;
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, today)) return "Aujourd'hui";
  if (sameDay(date, tomorrow)) return 'Demain';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date);
}

export default function RevisionDashboard({ userId, onBack, onOpenSet }: RevisionDashboardProps) {
  const [summaries, setSummaries] = useState<SetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const sets = await fetchSets(userId);
        const now = Date.now();
        const rows = await Promise.all(
          sets.map(async (set) => {
            const cards: VocabCard[] = await fetchCards(set.id);
            const progressMap = await fetchProgress(userId, cards.map((card) => card.id));
            let due = 0;
            let newCards = 0;
            let mastered = 0;
            let nextReviewAt: number | null = null;
            const dueCardIds: string[] = [];
            for (const card of cards) {
              const progress = progressMap.get(card.id);
              if (!progress) {
                due++;
                newCards++;
                dueCardIds.push(card.id);
                continue;
              }
              if (progress.box >= 4) mastered++;
              const dueAt = reviewAt(progress);
              if (!Number.isFinite(dueAt) || dueAt <= now) {
                due++;
                dueCardIds.push(card.id);
              }
              else if (nextReviewAt === null || dueAt < nextReviewAt) nextReviewAt = dueAt;
            }
            return { set, total: cards.length, due, newCards, mastered, nextReviewAt, dueCardIds };
          }),
        );
        if (!cancelled) setSummaries(rows.filter((row) => row.total > 0).sort((a, b) => b.due - a.due));
      } catch {
        if (!cancelled) setError('Impossible de calculer les révisions. Vérifie ta connexion puis réessaie.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [userId, reloadKey]);

  const totals = useMemo(() => summaries.reduce(
    (acc, row) => ({
      cards: acc.cards + row.total,
      due: acc.due + row.due,
      mastered: acc.mastered + row.mastered,
      newCards: acc.newCards + row.newCards,
    }),
    { cards: 0, due: 0, mastered: 0, newCards: 0 },
  ), [summaries]);

  return (
    <main className="mx-auto w-full max-w-3xl px-3 py-5">
      <div className="mb-5 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Retour à l'accueil">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nani Memo · Apprentissage</p>
          <h1 className="text-2xl font-black tracking-tight">Révisions intelligentes</h1>
        </div>
      </div>

      <section className="mb-5 overflow-hidden rounded-3xl border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-primary">
          <Sparkles className="h-5 w-5" />
          <span className="text-sm font-bold">Ton programme de révision</span>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground">
            <LoaderCircle className="h-5 w-5 animate-spin" /> Analyse de tes cartes…
          </div>
        ) : error ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>Réessayer</Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-primary/10 p-3">
                <p className="text-2xl font-black tabular-nums">{totals.due}</p>
                <p className="text-xs text-muted-foreground">À réviser</p>
              </div>
              <div className="rounded-2xl bg-secondary p-3">
                <p className="text-2xl font-black tabular-nums">{totals.newCards}</p>
                <p className="text-xs text-muted-foreground">Nouvelles</p>
              </div>
              <div className="rounded-2xl bg-secondary p-3">
                <p className="text-2xl font-black tabular-nums">{totals.mastered}</p>
                <p className="text-xs text-muted-foreground">Maîtrisées</p>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
              <span>Progression de maîtrise</span>
              <span className="font-semibold tabular-nums">{totals.cards ? Math.round((totals.mastered / totals.cards) * 100) : 0}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${totals.cards ? (totals.mastered / totals.cards) * 100 : 0}%` }} />
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              {totals.due > 0
                ? `${totals.due} carte${totals.due > 1 ? 's' : ''} attend${totals.due > 1 ? 'ent' : ''} une révision.`
                : totals.cards > 0
                  ? 'Bravo ! Aucune carte en retard. Reviens à la prochaine échéance.'
                  : 'Crée un set et ajoute des cartes pour commencer ton programme.'}
            </p>
          </>
        )}
      </section>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Tes matières et tes sets</h2>
        {!loading && <span className="text-xs text-muted-foreground">{summaries.length} set(s)</span>}
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><LoaderCircle className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : summaries.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Aucun set avec des cartes pour le moment. Ajoute des cartes à un set pour le voir ici.
        </div>
      ) : (
        <div className="space-y-3">
          {summaries.map((row) => (
            <section key={row.set.id} className="flex items-center gap-3 rounded-2xl border bg-card p-4">
              <SetIcon icon={row.set.icon} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{row.set.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.due > 0
                    ? `${row.due} à réviser · ${row.newCards} nouvelle(s)`
                    : row.nextReviewAt
                      ? `Prochaine révision : ${formatDate(row.nextReviewAt)}`
                      : 'Toutes les cartes sont à jour'}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${row.total ? (row.mastered / row.total) * 100 : 0}%` }} />
                </div>
              </div>
              <Button size="sm" className="shrink-0" onClick={() => onOpenSet(row.set, row.dueCardIds)}>
                <BookOpen className="mr-1.5 h-4 w-4" /> {row.due > 0 ? 'Réviser' : 'Ouvrir'}
              </Button>
            </section>
          ))}
        </div>
      )}
      <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
        Les échéances sont estimées à partir du niveau de maîtrise actuel : 1, 3, 7, 14 puis 30 jours. Les cartes jamais étudiées sont proposées immédiatement.
      </p>
      <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        Les réponses et les progrès continuent d'utiliser le système Nani Memo existant.
      </p>
    </main>
  );
}
