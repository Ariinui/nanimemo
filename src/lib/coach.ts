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

export function buildCoachContext(title: string, cards: VocabCard[], lesson: SetLesson | null, contextNote?: string): CoachContext {
  const notes = [lessonText(lesson), contextNote?.trim()].filter(Boolean);
  return { title, cards: cards.map((c) => ({ t: c.term, d: c.definition })), lesson: notes.length ? notes.join('\n\n').slice(0, 12000) : undefined };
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
  onerror: ((e?: unknown) => void) | null;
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

// Découpe en morceaux courts : Chrome coupe les longues lectures (~15 s) sans prévenir.
function chunks(text: string): string[] {
  const parts = stripMarkdown(text).slice(0, 2500).match(/[^.!?;:]+[.!?;:]?/g) ?? [];
  const out: string[] = [];
  let cur = '';
  for (const part of parts) {
    if ((cur + part).length > 180 && cur) {
      out.push(cur.trim());
      cur = '';
    }
    cur += part;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const VOICE_NAME_KEY = 'nanimemo_coach_voice_name';

export function frenchVoices(): SpeechSynthesisVoice[] {
  if (!('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fr'));
}

function voiceScore(v: SpeechSynthesisVoice): number {
  let score = 0;
  if (/natural|neural|online|enhanced|premium|wavenet|studio|siri/i.test(v.name)) score += 50;
  if (/google/i.test(v.name)) score += 20;
  if (!v.localService) score += 10; // voix « réseau » : en général plus naturelles
  if (/compact|espeak|robot/i.test(v.name)) score -= 30;
  if (v.lang.toLowerCase() === 'fr-fr') score += 5;
  return score;
}

/** Voix choisie par l'utilisateur, sinon la plus naturelle disponible sur l'appareil. */
export function pickVoice(): SpeechSynthesisVoice | null {
  const list = frenchVoices();
  if (list.length === 0) return null;
  const saved = localStorage.getItem(VOICE_NAME_KEY);
  const chosen = saved ? list.find((v) => v.name === saved) : undefined;
  return chosen ?? [...list].sort((a, b) => voiceScore(b) - voiceScore(a))[0];
}

export function savedVoiceName(): string {
  return localStorage.getItem(VOICE_NAME_KEY) ?? '';
}

export function saveVoiceName(name: string): void {
  if (name) localStorage.setItem(VOICE_NAME_KEY, name);
  else localStorage.removeItem(VOICE_NAME_KEY);
}

let speakToken = 0;

/** Lit le texte à voix haute ; la promesse se résout à la fin (ou si on coupe la parole). */
export function speakAsync(text: string): Promise<void> {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  window.speechSynthesis.cancel();
  const token = ++speakToken;
  const list = chunks(text);
  if (list.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let i = 0;
    const next = () => {
      if (token !== speakToken || i >= list.length) return resolve();
      const u = new SpeechSynthesisUtterance(list[i++]);
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'fr-FR';
      u.onend = next;
      u.onerror = () => resolve();
      window.speechSynthesis.speak(u);
    };
    next();
  });
}

export function speak(text: string): void {
  void speakAsync(text);
}

export function stopSpeaking(): void {
  speakToken++;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

export interface ListenResult {
  text: string;
  /** 'no-speech' = silence ; 'denied' = micro refusé ; 'other' = autre souci ; null = ok */
  error: 'no-speech' | 'denied' | 'other' | null;
}

/** Écoute UNE phrase. `onStart` reçoit de quoi couper l'écoute. */
export function listenOnce(onStart: (stop: () => void) => void): Promise<ListenResult> {
  const Rec = getRecognition();
  if (!Rec) return Promise.resolve({ text: '', error: 'other' });
  return new Promise((resolve) => {
    const rec = new Rec();
    let text = '';
    let error: ListenResult['error'] = null;
    rec.lang = 'fr-FR';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      text = e.results[0]?.[0]?.transcript ?? '';
    };
    rec.onerror = (e?: unknown) => {
      const code = (e as { error?: string } | undefined)?.error;
      error = code === 'no-speech' || code === 'aborted' ? 'no-speech' : code === 'not-allowed' || code === 'service-not-allowed' ? 'denied' : 'other';
    };
    rec.onend = () => resolve({ text: text.trim(), error: text.trim() ? null : error ?? 'no-speech' });
    onStart(() => rec.stop());
    try {
      rec.start();
    } catch {
      resolve({ text: '', error: 'other' });
    }
  });
}

/** Garde l'écran allumé pendant la conversation (si le navigateur le permet). */
export async function keepAwake(): Promise<() => void> {
  try {
    const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const lock = await nav.wakeLock?.request('screen');
    return () => void lock?.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
