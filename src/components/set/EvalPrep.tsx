import { useMemo, useState } from 'react';
import { CalendarCheck, Check, ChevronRight, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  buildPlan,
  clearEvalPlan,
  countdownMessage,
  daysUntil,
  formatDateFr,
  loadEvalPlan,
  saveEvalPlan,
  sessionFor,
  toDateStr,
  type EvalPlan,
} from '@/lib/evalPlan';
import type { StudyMode } from '@/types/vocab';

const MODE_LABEL: Record<StudyMode, string> = {
  cards: 'Cartes',
  learn: 'Apprendre',
  match: 'Associer',
  test: 'Test',
  lesson: 'Leçon',
  coach: 'Coach IA',
  errors: 'Mes erreurs',
};

interface EvalPrepProps {
  setId: string;
  onOpenMode: (mode: StudyMode) => void;
}

export default function EvalPrep({ setId, onOpenMode }: EvalPrepProps) {
  const [plan, setPlan] = useState<EvalPlan | null>(() => loadEvalPlan(setId));
  const [open, setOpen] = useState(false);
  const today = toDateStr(new Date());

  const persist = (next: EvalPlan | null) => {
    if (next) saveEvalPlan(setId, next);
    else clearEvalPlan(setId);
    setPlan(next);
  };

  const left = plan ? daysUntil(plan.date) : 0;
  const session = plan && left >= 0 ? sessionFor(left, plan.date) : null;
  const doneToday = !!plan?.doneDates.includes(today);

  const startSession = () => {
    if (!plan || !session) return;
    if (!plan.doneDates.includes(today)) persist({ ...plan, doneDates: [...plan.doneDates, today] });
    onOpenMode(session.mode);
  };

  return (
    <>
      {!plan ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-6 flex min-h-[3.75rem] w-full items-center gap-4 rounded-2xl border border-primary/40 bg-primary/10 px-4 text-left transition-all active:scale-[0.99]"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/5">
            <CalendarCheck className="h-7 w-7 text-primary" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">Préparer une éval</span>
            <span className="block text-sm text-muted-foreground">Un plan de révision jusqu’au jour J</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </button>
      ) : (
        <div className="mt-6 rounded-2xl border border-primary/40 bg-primary/10 p-4">
          <div className="flex items-start gap-3">
            <CalendarCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-tight">
                {left < 0 ? 'Contrôle passé' : left === 0 ? 'Contrôle aujourd’hui' : left === 1 ? 'Contrôle demain' : `Contrôle dans ${left} jours`}
              </p>
              <p className="text-sm text-muted-foreground first-letter:uppercase">{formatDateFr(plan.date)}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-primary"
            >
              Voir le plan
            </button>
          </div>
          {session ? (
            <>
              <p className="mt-3 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">Séance du jour : {session.title}</span> · {MODE_LABEL[session.mode]}
                <br />
                {session.hint}
              </p>
              <Button className="bg-brand-gradient mt-3 h-12 w-full rounded-full text-base" onClick={startSession}>
                {doneToday ? 'Refaire la séance' : 'Commencer la séance'}
              </Button>
              {doneToday && (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-success">
                  <Check className="h-4 w-4" /> Séance du jour faite
                </p>
              )}
            </>
          ) : (
            <Button variant="outline" className="mt-3 h-12 w-full rounded-full" onClick={() => persist(null)}>
              <Trash2 className="mr-2 h-4 w-4" /> Retirer ce contrôle
            </Button>
          )}
        </div>
      )}

      {open && (
        <EvalWizard
          existing={plan}
          onClose={() => setOpen(false)}
          onSave={(date) => {
            persist({ date, doneDates: plan?.doneDates ?? [] });
            setOpen(false);
          }}
          onDelete={() => {
            persist(null);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function EvalWizard({
  existing,
  onClose,
  onSave,
  onDelete,
}: {
  existing: EvalPlan | null;
  onClose: () => void;
  onSave: (date: string) => void;
  onDelete: () => void;
}) {
  const [date, setDate] = useState<string>(existing?.date ?? '');
  const [step, setStep] = useState<1 | 2>(existing ? 2 : 1);

  const chips = useMemo(() => {
    const out: { label: string; value: string }[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const label = i === 1 ? 'Demain' : i === 2 ? 'Après-demain' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' });
      out.push({ label, value: toDateStr(d) });
    }
    return out;
  }, []);

  const left = date ? daysUntil(date) : 0;
  const sessions = date && left >= 0 ? buildPlan(date) : [];
  const minDate = toDateStr(new Date());

  return (
    <div role="dialog" aria-modal="true" aria-label="Préparer une éval" className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-3 px-4 py-3">
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full" onClick={onClose} aria-label="Fermer">
            <X className="h-5 w-5" />
          </Button>
          <div className="flex flex-1 gap-1.5">
            <span className="bg-brand-gradient h-1.5 flex-1 rounded-full" />
            <span className={`h-1.5 flex-1 rounded-full ${step === 2 ? 'bg-brand-gradient' : 'bg-white/10'}`} />
          </div>
        </div>

        {step === 1 ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <h2 className="text-2xl font-bold">C’est quand, le contrôle ?</h2>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setDate(c.value)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-medium first-letter:uppercase transition-colors ${
                    date === c.value ? 'border-primary bg-primary/20 text-foreground' : 'bg-card text-muted-foreground'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <label className="space-y-1.5 text-sm text-muted-foreground">
              Ou choisis une autre date
              <input
                type="date"
                min={minDate}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="block h-12 w-full rounded-xl border bg-card px-3 text-base text-foreground outline-none focus:border-primary"
              />
            </label>
            <div className="mt-auto space-y-2 pb-2">
              <Button
                className="bg-brand-gradient h-12 w-full rounded-full text-base"
                disabled={!date || daysUntil(date) < 0}
                onClick={() => setStep(2)}
              >
                C’est noté
              </Button>
              <button type="button" onClick={onClose} className="min-h-11 w-full text-sm text-muted-foreground">
                Je veux juste apprendre
              </button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <div className="text-center">
              <p className="text-sm text-muted-foreground first-letter:uppercase">{date && formatDateFr(date)}</p>
              <p className="text-brand-gradient text-6xl font-black">{left <= 0 ? 'J' : `J-${left}`}</p>
              <p className="mt-1 text-lg font-semibold">{countdownMessage(left)}</p>
            </div>
            <ol className="space-y-2">
              {sessions.map((s) => (
                <li key={s.date} className="flex items-start gap-3 rounded-2xl border bg-card px-3 py-2.5">
                  <span className="mt-0.5 w-11 shrink-0 text-sm font-bold text-primary">{s.daysLeft === 0 ? 'Jour J' : `J-${s.daysLeft}`}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold">{s.title}</span>
                    <span className="block text-muted-foreground">{MODE_LABEL[s.mode]} · {s.hint}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-auto space-y-2 pb-2">
              <Button className="bg-brand-gradient h-12 w-full rounded-full text-base" onClick={() => onSave(date)} disabled={!date || left < 0}>
                {existing ? 'Mettre à jour le plan' : 'Enregistrer mon plan'}
              </Button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setStep(1)} className="min-h-11 flex-1 rounded-full border text-sm">
                  Changer la date
                </button>
                {existing && (
                  <button type="button" onClick={onDelete} className="min-h-11 flex-1 rounded-full border border-destructive/40 text-sm text-destructive">
                    Retirer le contrôle
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
