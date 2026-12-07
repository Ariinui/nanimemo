import { recordAnswer } from '@/lib/streak';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, RotateCcw, Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import StatsBar from '@/components/study/StatsBar';
import { generateTestSession, isAnswerCorrect } from '@/lib/quiz';
import { playCorrectSound, playWrongSound } from '@/lib/sound';
import AudioButton from '@/components/study/AudioButton';
import type { VocabCard, Question, QuestionType } from '@/types/vocab';

interface TestModeProps {
  cards: VocabCard[];
  onBack: () => void;
}

const TYPE_LABELS: { type: QuestionType; label: string }[] = [
  { type: 'qcm', label: 'Choix multiple' },
  { type: 'truefalse', label: 'Vrai ou faux' },
  { type: 'written', label: 'Réponses écrites' },
];

type Answered = { correct: boolean; given: string };

function formatTime(totalSeconds: number) {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const s = String(totalSeconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function TestMode({ cards, onBack }: TestModeProps) {
  const [step, setStep] = useState<'config' | 'active' | 'result'>('config');
  const [questionCount, setQuestionCount] = useState(Math.min(20, cards.length));
  const [allowedTypes, setAllowedTypes] = useState<Set<QuestionType>>(new Set(['qcm']));
  const [session, setSession] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<number, Answered>>({});
  const [writtenDrafts, setWrittenDrafts] = useState<Record<number, string>>({});

  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);

  const score = useMemo(
    () => Object.values(answers).filter((a) => a.correct).length,
    [answers]
  );
  const answeredCount = Object.keys(answers).length;

  // Série en cours : bonnes réponses d'affilée, dans l'ordre des questions
  const streak = useMemo(() => {
    let run = 0;
    for (let i = 0; i < session.length; i++) {
      if (!answers[i]) break;
      run = answers[i].correct ? run + 1 : 0;
    }
    return run;
  }, [answers, session.length]);

  useEffect(() => {
    if (step !== 'active') return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(id);
  }, [step]);

  if (cards.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Ce set ne contient aucune carte.</p>
        <Button variant="outline" onClick={onBack}>Retour</Button>
      </div>
    );
  }

  const toggleType = (type: QuestionType) => {
    setAllowedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size === 1) return next; // au moins un type actif
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const startTest = () => {
    setSession(generateTestSession(cards, questionCount, allowedTypes));
    setAnswers({});
    setWrittenDrafts({});
    startedAt.current = Date.now();
    setElapsed(0);
    setStep('active');
  };

  const finishTest = () => {
    setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
    setStep('result');
  };

  const restart = () => setStep('config');

  const submitAnswer = (index: number, raw: string | boolean) => {
    if (answers[index]) return;
    const question = session[index];
    const correct = isAnswerCorrect(question, raw);
    setAnswers((prev) => ({ ...prev, [index]: { correct, given: String(raw) } }));
    recordAnswer(correct);
    if (correct) playCorrectSound(); else playWrongSound();
  };

  if (step === 'config') {
    const maxQuestions = cards.length;
    return (
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-3 px-3 pb-3 pt-1">
        <div className="flex items-center justify-between">
          <Button variant="ghost" className="h-11 px-3" onClick={onBack}>
            <X className="h-4 w-4" />
            Fermer
          </Button>
        </div>

        <div className="anim-fade-up shadow-glow flex flex-1 flex-col rounded-3xl border bg-card p-4">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gradient text-primary-foreground shadow-md shadow-primary/30">
              <Settings2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">{cards.length} carte{cards.length !== 1 ? 's' : ''}</p>
              <h2 className="text-lg font-bold">Configurez votre test</h2>
            </div>
          </div>

          <div className="mb-5 flex items-center justify-between">
            <label htmlFor="qcount" className="text-sm font-medium">
              Questions <span className="text-muted-foreground">(max. {maxQuestions})</span>
            </label>
            <Input
              id="qcount"
              type="number"
              min={1}
              max={maxQuestions}
              value={questionCount}
              onChange={(e) => {
                const v = Number(e.target.value);
                setQuestionCount(Math.max(1, Math.min(maxQuestions, Number.isNaN(v) ? 1 : v)));
              }}
              className="w-20 text-center"
            />
          </div>

          <div className="my-auto space-y-1 border-t pt-4">
            {TYPE_LABELS.map(({ type, label }) => {
              const active = allowedTypes.has(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-3 text-left text-sm font-medium transition-colors hover:bg-accent"
                >
                  {label}
                  <span
                    className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                      active ? 'bg-primary' : 'bg-muted'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                        active ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <Button className="mt-4 h-14 w-full text-base" onClick={startTest}>
            Commencer le test
          </Button>
        </div>
      </div>
    );
  }

  if (step === 'result') {
    const pct = Math.round((score / session.length) * 100);
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-3 pb-3 pt-2">
        <div className="anim-pop shadow-glow flex flex-1 flex-col justify-center rounded-3xl border bg-card px-6 py-10 text-center">
          <p className="text-brand-gradient text-7xl font-black leading-none">{pct}%</p>
          <p className="mt-2 text-sm font-semibold text-muted-foreground">Votre score</p>
          <div className="mt-8 grid grid-cols-3 gap-2">
            <div>
              <p className="text-2xl font-extrabold text-success">{score}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Correctes</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-destructive">{session.length - score}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Fautes</p>
            </div>
            <div>
              <p className="text-2xl font-extrabold text-primary">{formatTime(elapsed)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Temps</p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {session.map((q, i) =>
            answers[i] && !answers[i].correct ? (
              <div key={i} className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
                <p className="font-medium">{q.direction === 'term-to-def' ? q.card.term : q.card.definition}</p>
                <p className="text-muted-foreground">
                  Attendu : {q.direction === 'term-to-def' ? q.card.definition : q.card.term}
                </p>
              </div>
            ) : null
          )}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onBack}>Retour au set</Button>
          <Button className="flex-1" onClick={restart}>
            <RotateCcw className="h-4 w-4" />
            Refaire le test
          </Button>
        </div>
      </div>
    );
  }

  const allAnswered = session.length > 0 && Object.keys(answers).length === session.length;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 px-3 pb-4 pt-1">
      <div className="sticky top-0 z-10 -mx-3 space-y-2 border-b bg-background/95 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full" onClick={onBack} aria-label="Quitter" title="Quitter">
            <X className="h-5 w-5" />
          </Button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">
            Question {Math.min(answeredCount + 1, session.length)} / {session.length}
          </span>
          <span className="text-sm font-semibold tabular-nums">
            <span className="text-primary">{score}</span>
            <span className="text-muted-foreground">/{session.length}</span>
          </span>
          <span className="flex items-center gap-1 text-sm font-semibold tabular-nums text-primary">
            <Clock className="h-4 w-4" />
            {formatTime(elapsed)}
          </span>
        </div>
        <div className="flex gap-0.5 px-1">
          {session.map((_, i) => (
            <span
              key={i}
              className={`h-2 flex-1 rounded-full transition-colors ${
                answers[i]
                  ? answers[i].correct
                    ? 'bg-success'
                    : 'bg-destructive'
                  : i === answeredCount
                    ? 'bg-primary'
                    : 'bg-secondary'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {session.map((question, i) => {
          const answered = answers[i];
          return (
            <div key={i} className="anim-fade-up rounded-3xl border bg-card p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {question.direction === 'term-to-def' ? 'Terme' : 'Définition'}
                </span>
                <span className="text-xs text-muted-foreground">{i + 1} sur {session.length}</span>
              </div>
              <div className="mb-4 flex items-start gap-2">
                <p className="min-w-0 flex-1 break-words text-xl font-bold leading-snug">
                  {question.direction === 'term-to-def' ? question.card.term : question.card.definition}
                </p>
                {question.direction === 'term-to-def' && question.card.audio_url && (
                  <AudioButton url={question.card.audio_url} label={question.card.term} className="-mt-1.5" />
                )}
              </div>

              {question.type === 'qcm' && (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {question.choices.map((choice, ci) => {
                    const isCorrectChoice = ci === question.correctIndex;
                    const isGiven = answered?.given === String(ci);
                    return (
                      <button
                        key={ci}
                        type="button"
                        disabled={!!answered}
                        onClick={() => submitAnswer(i, String(ci))}
                        className={`min-h-14 rounded-2xl border px-4 py-3.5 text-left text-base font-medium leading-snug transition-colors ${
                          answered && isCorrectChoice
                            ? 'border-success bg-success/10'
                            : answered && isGiven && !isCorrectChoice
                              ? 'border-destructive bg-destructive/10'
                              : 'hover:border-primary/50 hover:bg-accent'
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              )}

              {question.type === 'truefalse' && (
                <div className="space-y-2">
                  <p className="rounded-2xl border bg-muted/40 p-3.5 text-base">{question.shownAnswer}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!!answered}
                      onClick={() => submitAnswer(i, true)}
                      className={`min-h-14 rounded-2xl border px-4 py-3 text-base font-semibold transition-colors ${
                        answered && question.isCorrect ? 'border-success bg-success/10' : 'hover:bg-accent'
                      }`}
                    >
                      Vrai
                    </button>
                    <button
                      type="button"
                      disabled={!!answered}
                      onClick={() => submitAnswer(i, false)}
                      className={`min-h-14 rounded-2xl border px-4 py-3 text-base font-semibold transition-colors ${
                        answered && !question.isCorrect ? 'border-success bg-success/10' : 'hover:bg-accent'
                      }`}
                    >
                      Faux
                    </button>
                  </div>
                </div>
              )}

              {question.type === 'written' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitAnswer(i, writtenDrafts[i] ?? '');
                  }}
                  className="space-y-2"
                >
                  <Input
                    className="h-14 rounded-2xl px-4 text-lg"
                    value={writtenDrafts[i] ?? ''}
                    onChange={(e) => setWrittenDrafts((prev) => ({ ...prev, [i]: e.target.value }))}
                    disabled={!!answered}
                    placeholder={question.direction === 'term-to-def' ? 'Écris la définition...' : 'Écris le terme...'}
                  />
                  {!answered && (
                    <Button type="submit" className="h-12 px-5 text-base" disabled={!(writtenDrafts[i] ?? '').trim()}>
                      <Check className="h-4 w-4" />
                      Valider
                    </Button>
                  )}
                </form>
              )}

              {answered && !answered.correct && question.type !== 'qcm' && question.type !== 'truefalse' && (
                <p className="mt-2 text-sm text-destructive">
                  Réponse attendue : {question.direction === 'term-to-def' ? question.card.definition : question.card.term}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <StatsBar good={score} review={answeredCount - score} streak={streak} />

      <Button className="mt-1 h-14 text-base" disabled={!allAnswered} onClick={finishTest}>
        Terminer le test
      </Button>
    </div>
  );
}
