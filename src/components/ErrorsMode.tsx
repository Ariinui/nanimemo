import { useMemo, useState } from 'react';
import { Check, Flame, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StudyTopBar from '@/components/study/StudyTopBar';
import { errorCards } from '@/lib/errors';
import { tryGenerateQcm } from '@/lib/quiz';
import { playCorrectSound, playWrongSound } from '@/lib/sound';
import { recordAnswer } from '@/lib/streak';
import { upsertProgress } from '@/lib/vocabApi';
import type { MasteryBox, QcmQuestion, VocabCard, VocabProgress } from '@/types/vocab';

const SESSION_SIZE = 5;

type Item = { card: VocabCard; qcm: QcmQuestion | null };

function buildItems(cards: VocabCard[], progress: Map<string, VocabProgress>, fixed: Set<string>): Item[] {
  return errorCards(cards, progress)
    .filter((c) => !fixed.has(c.id))
    .slice(0, SESSION_SIZE)
    .map((card) => {
      const dir = Math.random() < 0.5 ? 'term-to-def' : 'def-to-term';
      const other = dir === 'term-to-def' ? 'def-to-term' : 'term-to-def';
      return { card, qcm: tryGenerateQcm(cards, card, dir) ?? tryGenerateQcm(cards, card, other) };
    });
}

interface ErrorsModeProps {
  cards: VocabCard[];
  progress: Map<string, VocabProgress>;
  userId: string;
  onBack: () => void;
}

/** « Mes erreurs » : 5 questions sur les termes les plus ratés (comme l'entraînement du jour de Wilgo). */
export default function ErrorsMode({ cards, progress, userId, onBack }: ErrorsModeProps) {
  const [prog, setProg] = useState(() => new Map(progress));
  const [items, setItems] = useState<Item[]>(() => buildItems(cards, progress, new Set()));
  const [fixed, setFixed] = useState<Set<string>>(() => new Set());
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [fixedCount, setFixedCount] = useState(0);

  const item = items[index];
  const remaining = useMemo(() => errorCards(cards, prog).filter((c) => !fixed.has(c.id)).length, [cards, prog, fixed]);

  const commit = (correct: boolean) => {
    const prev = prog.get(item.card.id);
    const box = (correct ? Math.min(5, (prev?.box ?? 1) + 1) : 1) as MasteryBox;
    const patch = {
      box,
      correct_count: (prev?.correct_count ?? 0) + (correct ? 1 : 0),
      wrong_count: (prev?.wrong_count ?? 0) + (correct ? 0 : 1),
    };
    setProg((m) =>
      new Map(m).set(item.card.id, {
        ...(prev as VocabProgress),
        ...patch,
        id: prev?.id ?? '',
        user_id: userId,
        card_id: item.card.id,
        last_seen_at: new Date().toISOString(),
      }),
    );
    void upsertProgress(userId, item.card.id, patch);
    recordAnswer(correct);
    if (correct) {
      setFixed((f) => new Set(f).add(item.card.id));
      setScore((s) => s + 1);
      playCorrectSound();
    } else playWrongSound();
  };

  const next = () => {
    setIndex((i) => i + 1);
    setPicked(null);
    setRevealed(false);
  };

  const again = () => {
    setItems(buildItems(cards, prog, fixed));
    setIndex(0);
    setScore(0);
    setPicked(null);
    setRevealed(false);
    setFixedCount((n) => n + 1);
  };

  const header = (
    <StudyTopBar onBack={onBack}>
      <p className="truncate text-sm font-semibold">
        Mes erreurs{item ? ` · ${index + 1} / ${items.length}` : ''}
      </p>
    </StudyTopBar>
  );

  if (items.length === 0 || !item) {
    const none = items.length === 0;
    return (
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-2 px-3 py-2">
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          {none ? (
            <>
              <Flame className="h-12 w-12 text-warning" />
              <p className="text-xl font-bold">Aucune erreur à retravailler</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                {fixedCount > 0 ? 'Tout est rattrapé, bravo !' : 'Étudie ce set avec Apprendre ou Test : les termes ratés arriveront ici.'}
              </p>
            </>
          ) : (
            <>
              <p className="text-brand-gradient text-5xl font-black">
                {score} / {items.length}
              </p>
              <p className="text-sm text-muted-foreground">
                {remaining > 0 ? `Encore ${remaining} terme${remaining > 1 ? 's' : ''} à retravailler.` : 'Plus aucune erreur à retravailler, bravo !'}
              </p>
              {remaining > 0 && (
                <Button className="bg-brand-gradient h-12 rounded-full px-6" onClick={again}>
                  <RotateCcw className="mr-2 h-4 w-4" /> Encore {Math.min(SESSION_SIZE, remaining)}
                </Button>
              )}
            </>
          )}
          <Button variant="outline" className="h-12 rounded-full px-6" onClick={onBack}>
            Retour au set
          </Button>
        </div>
      </div>
    );
  }

  const answered = picked !== null || revealed;
  const q = item.qcm;
  const prompt = q ? (q.direction === 'term-to-def' ? q.card.term : q.card.definition) : item.card.term;
  const answerText = q ? q.choices[q.correctIndex] : item.card.definition;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-3 px-3 py-2">
      {header}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        <p className="text-sm text-muted-foreground">
          {q ? 'Choisis la bonne réponse.' : 'Essaie de te souvenir, puis révèle la réponse.'}
        </p>
        <p className="break-words text-2xl font-bold leading-snug">{prompt}</p>

        {q ? (
          <div className="space-y-2">
            {q.choices.map((c, i) => {
              const right = picked !== null && i === q.correctIndex;
              const wrong = picked === i && i !== q.correctIndex;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => {
                    setPicked(i);
                    commit(i === q.correctIndex);
                  }}
                  className={`flex min-h-12 w-full items-center gap-2 rounded-2xl border px-4 py-2 text-left text-base transition-all ${
                    right ? 'border-success bg-success/15' : wrong ? 'border-destructive bg-destructive/15' : 'bg-card hover:border-primary/40'
                  }`}
                >
                  <span className="min-w-0 flex-1 break-words">{c}</span>
                  {right && <Check className="h-5 w-5 shrink-0 text-success" />}
                  {wrong && <X className="h-5 w-5 shrink-0 text-destructive" />}
                </button>
              );
            })}
          </div>
        ) : !revealed ? (
          <Button variant="outline" className="h-12 rounded-full" onClick={() => setRevealed(true)}>
            Révéler la réponse
          </Button>
        ) : (
          <>
            <p className="rounded-2xl border bg-card px-4 py-3 text-lg">{answerText}</p>
            {picked === null && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="h-12 rounded-full border-destructive/50 text-destructive"
                  onClick={() => {
                    setPicked(-1);
                    commit(false);
                  }}
                >
                  Je ne savais pas
                </Button>
                <Button
                  className="bg-brand-gradient h-12 rounded-full"
                  onClick={() => {
                    setPicked(-2);
                    commit(true);
                  }}
                >
                  Je savais
                </Button>
              </div>
            )}
          </>
        )}

        {q && answered && picked !== q.correctIndex && (
          <p className="rounded-xl border bg-card px-3 py-2 text-sm text-muted-foreground">
            Bonne réponse : <span className="font-semibold text-foreground">{answerText}</span>
          </p>
        )}
      </div>
      {picked !== null && (
        <Button className="bg-brand-gradient h-12 shrink-0 rounded-full" onClick={next}>
          {index + 1 >= items.length ? 'Voir mon score' : 'Suivant'}
        </Button>
      )}
    </div>
  );
}

