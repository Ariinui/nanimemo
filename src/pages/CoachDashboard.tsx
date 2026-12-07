import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bot, BookOpen, CalendarClock, CheckCircle2, Flame, LoaderCircle, RefreshCw, Sparkles, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SetIcon from '@/components/set/SetIcon';
import CoachMode from '@/components/CoachMode';
import { fetchCards, fetchProgress, fetchSets } from '@/lib/vocabApi';
import type { VocabCard, VocabProgress, VocabSet } from '@/types/vocab';

const INTERVAL_DAYS: Record<number, number> = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };
const DAY_MS = 24 * 60 * 60 * 1000;
const COACH_CARD_LIMIT = 60;

interface CardInsight {
  card: VocabCard;
  set: VocabSet;
  progress: VocabProgress | null;
  dueAt: number;
  due: boolean;
  fragile: boolean;
  priority: number;
}

interface SetInsight {
  set: VocabSet;
  total: number;
  due: number;
  newCards: number;
  fragile: number;
  mastered: number;
  dueCardIds: string[];
  nextReviewAt: number | null;
}

interface CoachDashboardProps {
  userId: string;
  onBack: () => void;
  onOpenSet: (set: VocabSet, dueCardIds: string[]) => void;
}

function getDueAt(progress: VocabProgress | null): number {
  if (!progress) return 0;
  const interval = INTERVAL_DAYS[progress.box] ?? 0;
  const lastSeen = Date.parse(progress.last_seen_at);
  return Number.isFinite(lastSeen) ? lastSeen + interval * DAY_MS : 0;
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(timestamp));
}

export default function CoachDashboard({ userId, onBack, onOpenSet }: CoachDashboardProps) {
  const [sets, setSets] = useState<SetInsight[]>([]);
  const [insights, setInsights] = useState<CardInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [openCoach, setOpenCoach] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const sourceSets = await fetchSets(userId);
        const allInsights: CardInsight[] = [];
        const summaries = await Promise.all(sourceSets.map(async (set) => {
          const cards = await fetchCards(set.id);
          const progressMap = await fetchProgress(userId, cards.map((card) => card.id));
          const now = Date.now();
          let due = 0;
          let newCards = 0;
          let fragile = 0;
          let mastered = 0;
          let nextReviewAt: number | null = null;
          const dueCardIds: string[] = [];

          for (const card of cards) {
            const progress = progressMap.get(card.id) ?? null;
            const dueAt = getDueAt(progress);
            const isDue = !progress || dueAt <= now;
            const isFragile = !!progress && progress.wrong_count > 0 && progress.box < 5;
            if (isDue) {
              due++;
              dueCardIds.push(card.id);
            } else if (nextReviewAt === null || dueAt < nextReviewAt) {
              nextReviewAt = dueAt;
            }
            if (!progress) newCards++;
            if (isFragile) fragile++;
            if (progress && progress.box >= 4) mastered++;

            const overdueDays = isDue && progress ? Math.max(0, (now - dueAt) / DAY_MS) : 0;
            const errorRatio = progress
              ? progress.wrong_count / Math.max(1, progress.correct_count + progress.wrong_count)
              : 0;
            const priority = (isDue ? 100 : 0) + (isFragile ? 35 : 0) +
              errorRatio * 30 + (6 - (progress?.box ?? 1)) * 3 + Math.min(30, overdueDays);
            allInsights.push({ card, set, progress, dueAt, due: isDue, fragile: isFragile, priority });
          }

          return { set, total: cards.length, due, newCards, fragile, mastered, dueCardIds, nextReviewAt };
        }));

        if (!cancelled) {
          setSets(summaries.filter((row) => row.total > 0).sort((a, b) => b.due - a.due || b.fragile - a.fragile));
          setInsights(allInsights.sort((a, b) => b.priority - a.priority));
        }
      } catch {
        if (!cancelled) setError('Impossible d’analyser tes sets. Vérifie ta connexion puis réessaie.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [userId, reloadKey]);

  const totals = useMemo(() => sets.reduce((acc, row) => ({
    cards: acc.cards + row.total,
    due: acc.due + row.due,
    newCards: acc.newCards + row.newCards,
    fragile: acc.fragile + row.fragile,
    mastered: acc.mastered + row.mastered,
  }), { cards: 0, due: 0, newCards: 0, fragile: 0, mastered: 0 }), [sets]);

  const priorityInsights = useMemo(
    () => insights.filter((item) => item.due || item.fragile).slice(0, COACH_CARD_LIMIT),
    [insights],
  );
  const coachCards = useMemo(() => {
    const selected = priorityInsights.length > 0 ? priorityInsights : insights.slice(0, COACH_CARD_LIMIT);
    return selected.map(({ card, set }) => ({
      ...card,
      term: `[${set.title}] ${card.term}`,
    }));
  }, [insights, priorityInsights]);

  const coachNote = useMemo(() => {
    const lines = [
      'Tu es le coach pédagogique global de Nani Memo. Tu accompagnes l’apprenant à partir de toutes ses matières, pas d’un seul set.',
      `Bilan actuel : ${totals.cards} cartes, ${totals.due} à revoir maintenant, ${totals.newCards} nouvelles et ${totals.fragile} fragiles (déjà ratées et pas encore stabilisées).`,
      'Les cartes fournies sont classées par priorité adaptative. Le nom du set apparaît entre crochets devant chaque terme.',
      'Adapte tes explications, exemples et quiz aux cartes fragiles et échues. Commence par les notions les plus urgentes, vérifie la compréhension, explique les erreurs sans jugement et propose une prochaine petite étape concrète. Ne prétends pas avoir modifié les échéances ou enregistré une réponse.',
      'Répartition par set :',
      ...sets.map((row) => `- ${row.set.title} : ${row.due} à revoir, ${row.fragile} fragile(s), ${row.newCards} nouvelle(s) sur ${row.total}.`),
    ];
    return lines.join('\n');
  }, [sets, totals]);

  const focus = sets.find((row) => row.due > 0 || row.fragile > 0);
  const nextReview = sets
    .map((row) => row.nextReviewAt)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b)[0];

  if (openCoach) {
    return (
      <CoachMode
        title="Toutes tes matières"
        cards={coachCards}
        lesson={null}
        contextNote={coachNote}
        onBack={() => setOpenCoach(false)}
      />
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-3 py-5">
      <div className="mb-5 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Retour à l’accueil">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nani Memo · Assistant personnel</p>
          <h1 className="text-2xl font-black tracking-tight">Coach IA</h1>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setReloadKey((key) => key + 1)} aria-label="Actualiser l’analyse">
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Analyse de tous tes sets…
        </div>
      ) : error ? (
        <section className="rounded-2xl border border-destructive/40 bg-destructive/5 p-5">
          <p className="text-sm text-destructive">{error}</p>
          <Button className="mt-3" variant="outline" onClick={() => setReloadKey((key) => key + 1)}>Réessayer</Button>
        </section>
      ) : (
        <>
          <section className="mb-4 overflow-hidden rounded-3xl border bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2 text-primary">
              <Sparkles className="h-5 w-5" />
              <span className="text-sm font-bold">Ton bilan d’apprentissage</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-2xl bg-primary/10 p-3">
                <p className="text-2xl font-black tabular-nums">{totals.due}</p>
                <p className="text-xs text-muted-foreground">À revoir</p>
              </div>
              <div className="rounded-2xl bg-secondary p-3">
                <p className="text-2xl font-black tabular-nums">{totals.fragile}</p>
                <p className="text-xs text-muted-foreground">Fragiles</p>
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
              <span>Maîtrise des cartes</span>
              <span className="font-semibold tabular-nums">{totals.cards ? Math.round((totals.mastered / totals.cards) * 100) : 0}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${totals.cards ? (totals.mastered / totals.cards) * 100 : 0}%` }} />
            </div>
          </section>

          <section className="mb-5 rounded-3xl border border-primary/25 bg-primary/5 p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15">
                <Bot className="h-6 w-6 text-primary" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-bold">Ton Coach IA adaptatif</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Il utilise les résultats de tes sets pour cibler les notions oubliées, adapter les explications et créer des quiz sur tes points faibles.
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-card p-3">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Target className="h-4 w-4 text-primary" /> Priorité recommandée
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {focus
                  ? `Commence par « ${focus.set.title} » : ${focus.due} carte(s) échue(s) et ${focus.fragile} notion(s) fragile(s).`
                  : totals.cards > 0
                    ? nextReview ? `Tout est à jour. Prochaine échéance estimée : ${formatDate(nextReview)}.` : 'Toutes tes cartes sont à jour.'
                    : 'Ajoute des cartes à un set pour que le coach puisse établir ton programme.'}
              </p>
            </div>
            <Button className="mt-4 h-12 w-full bg-brand-gradient" onClick={() => setOpenCoach(true)} disabled={coachCards.length === 0}>
              <Sparkles className="mr-2 h-4 w-4" /> Discuter avec mon Coach IA
            </Button>
          </section>

          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">Mes sets et leurs priorités</h2>
            <span className="text-xs text-muted-foreground">{sets.length} set(s)</span>
          </div>
          {sets.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              Aucun set avec des cartes. Crée un set et importe tes premières notions.
            </div>
          ) : (
            <div className="space-y-3">
              {sets.map((row) => (
                <section key={row.set.id} className="flex items-center gap-3 rounded-2xl border bg-card p-4">
                  <SetIcon icon={row.set.icon} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{row.set.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.due > 0
                        ? `${row.due} à revoir · ${row.fragile} fragile(s) · ${row.newCards} nouvelle(s)`
                        : row.nextReviewAt ? `Prochaine révision : ${formatDate(row.nextReviewAt)}` : 'Aucune échéance'}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-brand-gradient" style={{ width: `${row.total ? (row.mastered / row.total) * 100 : 0}%` }} />
                    </div>
                  </div>
                  <Button size="sm" className="shrink-0" onClick={() => onOpenSet(row.set, row.dueCardIds)}>
                    <BookOpen className="mr-1 h-4 w-4" /> {row.due > 0 ? 'Réviser' : 'Ouvrir'}
                  </Button>
                </section>
              ))}
            </div>
          )}
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" />
            Échéances estimées selon les boîtes de maîtrise : 1, 3, 7, 14 et 30 jours. Les cartes jamais étudiées sont prioritaires.
          </p>
          <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            Les progrès restent enregistrés dans le système Nani Memo existant.
          </p>
        </>
      )}
    </main>
  );
}
