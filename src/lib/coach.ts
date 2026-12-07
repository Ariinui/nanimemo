import type { SetLesson, VocabCard } from '@/types/vocab';

// Worker Cloudflare « nanimemo-coach » (Workers AI, plan gratuit). Aucune clé dans l'app.
const COACH_URL =
  (import.meta.env.VITE_COACH_URL as string | undefined) || 'https://nanimemo-coach.alfredhenrypicard-67b.workers.dev';

export interface CoachMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CoachQuizQuestion {
  question: string;
  choices: string[];
  answer: number;
  explanation: string;
}

export interface CoachContext {
  title: string;
  cards: { t: string; d: string }[];
  lesson?: string;
}

function lessonText(lesson: SetLesson | null): string | undefined {
  if (!lesson) return undefined;
  const parts: string[] = [];
  if (lesson.intro) parts.push(lesson.intro);
  for (const tip of lesson.tips ?? []) parts.push(`${tip.title} : ${tip.body}`);
  if (lesson.warning) parts.push(`Attention : ${lesson.warning}`);
  const text = parts.join('\n').trim();
  return text ? text.slice(0, 6000) : undefined;
}

export function buildCoachContext(title: string, cards: VocabCard[], lesson: SetLesson | null): CoachContext {
  return { title, cards: cards.map((c) => ({ t: c.term, d: c.definition })), lesson: lessonText(lesson) };
}

async function call<T>(body: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(COACH_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Pas de connexion au coach. Vérifie ta connexion.');
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Le coach est indisponible, réessaie.');
  return data;
}

export async function coachChat(context: CoachContext, messages: CoachMessage[]): Promise<string> {
  return (await call<{ text: string }>({ task: 'chat', context, messages })).text;
}

export async function coachQuiz(context: CoachContext, count = 5): Promise<CoachQuizQuestion[]> {
  return (await call<{ quiz: CoachQuizQuestion[] }>({ task: 'quiz', context, count })).quiz;
}

export async function coachSheet(context: CoachContext): Promise<string> {
  return (await call<{ text: string }>({ task: 'sheet', context })).text;
}

// --- Voix (navigateur, gratuit) ---

type RecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function getRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function stripMarkdown(text: string): string {
  return text
    .replace(/[*_`#>]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speak(text: string): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(stripMarkdown(text).slice(0, 1500));
  u.lang = 'fr-FR';
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}
