import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FileText, ListChecks, LoaderCircle, MessageCircle, Mic, RotateCcw, Send, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import MiniMarkdown from '@/components/study/MiniMarkdown';
import StudyTopBar from '@/components/study/StudyTopBar';
import {
  buildCoachContext,
  coachChat,
  coachQuiz,
  coachSheet,
  getRecognition,
  speak,
  stopSpeaking,
  type CoachMessage,
  type CoachQuizQuestion,
} from '@/lib/coach';
import { playCorrectSound, playWrongSound } from '@/lib/sound';
import type { SetLesson, VocabCard } from '@/types/vocab';

type Tab = 'chat' | 'quiz' | 'sheet';

const TABS: { id: Tab; label: string; icon: typeof MessageCircle }[] = [
  { id: 'chat', label: 'Coach', icon: MessageCircle },
  { id: 'quiz', label: 'Quiz IA', icon: ListChecks },
  { id: 'sheet', label: 'Fiche', icon: FileText },
];

const VOICE_KEY = 'nanimemo_coach_voice';
const SUGGESTIONS = ['Explique-moi les points difficiles', 'Donne-moi des exemples', 'Interroge-moi sur ce set'];

interface CoachModeProps {
  title: string;
  cards: VocabCard[];
  lesson: SetLesson | null;
  onBack: () => void;
}

export default function CoachMode({ title, cards, lesson, onBack }: CoachModeProps) {
  const [tab, setTab] = useState<Tab>('chat');
  const context = useMemo(() => buildCoachContext(title, cards, lesson), [title, cards, lesson]);
  const [voice, setVoice] = useState(() => localStorage.getItem(VOICE_KEY) === '1');

  useEffect(() => () => stopSpeaking(), []);

  const toggleVoice = () => {
    const next = !voice;
    setVoice(next);
    localStorage.setItem(VOICE_KEY, next ? '1' : '0');
    if (!next) stopSpeaking();
  };

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-2 px-3 py-2">
      <StudyTopBar
        onBack={onBack}
        right={
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-full"
            onClick={toggleVoice}
            aria-label={voice ? 'Couper la voix du coach' : 'Activer la voix du coach'}
            aria-pressed={voice}
            title={voice ? 'Voix activée' : 'Voix coupée'}
          >
            {voice ? <Volume2 className="h-5 w-5 text-primary" /> : <VolumeX className="h-5 w-5" />}
          </Button>
        }
      >
        <p className="truncate text-sm font-semibold">Coach IA · {title}</p>
      </StudyTopBar>

      <div className="flex shrink-0 gap-1 rounded-2xl border bg-card p-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition-all ${
              tab === id ? 'bg-brand-gradient text-primary-foreground shadow-md shadow-primary/30' : 'text-muted-foreground hover:bg-white/5'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {tab === 'chat' && <ChatPane context={context} voice={voice} />}
        {tab === 'quiz' && <QuizPane context={context} />}
        {tab === 'sheet' && <SheetPane context={context} voice={voice} />}
      </div>
    </div>
  );
}

type Ctx = ReturnType<typeof buildCoachContext>;

function ChatPane({ context, voice }: { context: Ctx; voice: boolean }) {
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const canListen = useMemo(() => getRecognition() !== null, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, busy]);

  useEffect(() => () => recRef.current?.stop(), []);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || busy) return;
    const next: CoachMessage[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setInput('');
    setError('');
    setBusy(true);
    try {
      const reply = await coachChat(context, next);
      setMessages([...next, { role: 'assistant', content: reply }]);
      if (voice) speak(reply);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Le coach est indisponible.');
    } finally {
      setBusy(false);
    }
  };

  const listen = () => {
    const Rec = getRecognition();
    if (!Rec) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    stopSpeaking();
    const rec = new Rec();
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const said = e.results[0]?.[0]?.transcript ?? '';
      if (said) void send(said);
    };
    rec.onerror = () => setError("Micro indisponible : autorise-le dans les réglages du navigateur.");
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {messages.length === 0 && (
          <div className="space-y-3 pt-2">
            <p className="text-sm text-muted-foreground">
              Pose une question sur ce set : le coach répond avec ton contenu{canListen ? ', à l’écrit ou à la voix (micro)' : ''}.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="min-h-11 rounded-full border bg-card px-4 text-sm transition-colors hover:border-primary/40"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                m.role === 'user' ? 'bg-brand-gradient text-primary-foreground' : 'border bg-card text-muted-foreground'
              }`}
            >
              {m.role === 'user' ? <p className="whitespace-pre-wrap break-words text-[0.95rem]">{m.content}</p> : <MiniMarkdown text={m.content} />}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" /> Le coach réfléchit…
          </div>
        )}
        {error && <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <div ref={endRef} />
      </div>

      <form
        className="flex shrink-0 items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        {canListen && (
          <Button
            type="button"
            variant={listening ? 'default' : 'outline'}
            size="icon"
            className={`h-12 w-12 shrink-0 rounded-full ${listening ? 'animate-pulse' : ''}`}
            onClick={listen}
            disabled={busy}
            aria-label={listening ? 'Arrêter le micro' : 'Parler au coach'}
          >
            <Mic className="h-5 w-5" />
          </Button>
        )}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder="Ta question…"
          aria-label="Ta question pour le coach"
          className="h-12 min-w-0 flex-1 rounded-full border bg-card px-4 text-base outline-none focus:border-primary"
        />
        <Button type="submit" size="icon" className="bg-brand-gradient h-12 w-12 shrink-0 rounded-full" disabled={busy || !input.trim()} aria-label="Envoyer">
          <Send className="h-5 w-5" />
        </Button>
      </form>
    </div>
  );
}

function QuizPane({ context }: { context: Ctx }) {
  const [questions, setQuestions] = useState<CoachQuizQuestion[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  const start = async () => {
    setLoading(true);
    setError('');
    try {
      setQuestions(await coachQuiz(context, 5));
      setIndex(0);
      setPicked(null);
      setScore(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Le coach est indisponible.');
    } finally {
      setLoading(false);
    }
  };

  if (!questions) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <ListChecks className="h-12 w-12 text-primary" />
        <p className="max-w-xs text-sm text-muted-foreground">
          Le coach invente 5 questions à choix multiples sur ce set, différentes à chaque fois, avec une explication.
        </p>
        {error && <p className="max-w-xs rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button className="bg-brand-gradient h-12 rounded-full px-6 text-base" onClick={() => void start()} disabled={loading}>
          {loading ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Création…</> : 'Générer un quiz'}
        </Button>
      </div>
    );
  }

  if (index >= questions.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p className="text-4xl font-bold text-brand-gradient">
          {score} / {questions.length}
        </p>
        <p className="text-sm text-muted-foreground">{score === questions.length ? 'Sans faute, bravo !' : 'Continue, tu progresses.'}</p>
        <Button className="bg-brand-gradient h-12 rounded-full px-6" onClick={() => void start()} disabled={loading}>
          <RotateCcw className="mr-2 h-4 w-4" /> {loading ? 'Création…' : 'Nouveau quiz'}
        </Button>
      </div>
    );
  }

  const q = questions[index];
  const answered = picked !== null;
  const choose = (i: number) => {
    if (answered) return;
    setPicked(i);
    if (i === q.answer) {
      setScore((s) => s + 1);
      playCorrectSound();
    } else playWrongSound();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <p className="text-xs font-semibold text-muted-foreground">
        Question {index + 1} / {questions.length}
      </p>
      <p className="text-lg font-semibold leading-snug">{q.question}</p>
      <div className="space-y-2">
        {q.choices.map((c, i) => {
          const right = answered && i === q.answer;
          const wrong = answered && i === picked && i !== q.answer;
          return (
            <button
              key={i}
              type="button"
              onClick={() => choose(i)}
              disabled={answered}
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
      {answered && (
        <>
          {q.explanation && <p className="rounded-xl border bg-card px-3 py-2 text-sm text-muted-foreground">{q.explanation}</p>}
          <Button className="bg-brand-gradient h-12 rounded-full" onClick={() => { setIndex(index + 1); setPicked(null); }}>
            {index + 1 >= questions.length ? 'Voir mon score' : 'Suivant'}
          </Button>
        </>
      )}
    </div>
  );
}

function SheetPane({ context, voice }: { context: Ctx; voice: boolean }) {
  const [sheet, setSheet] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const generate = async () => {
    setLoading(true);
    setError('');
    try {
      const text = await coachSheet(context);
      setSheet(text);
      if (voice) speak(text);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Le coach est indisponible.');
    } finally {
      setLoading(false);
    }
  };

  if (!sheet) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <FileText className="h-12 w-12 text-primary" />
        <p className="max-w-xs text-sm text-muted-foreground">Le coach résume ce set en une fiche de révision : l’essentiel, et les pièges à éviter.</p>
        {error && <p className="max-w-xs rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <Button className="bg-brand-gradient h-12 rounded-full px-6 text-base" onClick={() => void generate()} disabled={loading}>
          {loading ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Rédaction…</> : 'Créer la fiche'}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="min-h-0 flex-1 overflow-y-auto rounded-2xl border bg-card p-4 text-muted-foreground">
        <MiniMarkdown text={sheet} />
      </div>
      <Button variant="outline" className="h-12 shrink-0 rounded-full" onClick={() => void generate()} disabled={loading}>
        <RotateCcw className="mr-2 h-4 w-4" /> {loading ? 'Rédaction…' : 'Refaire la fiche'}
      </Button>
    </div>
  );
}
