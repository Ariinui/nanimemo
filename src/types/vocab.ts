export interface VocabSet {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  /** « book:<couleur> », un emoji, ou null — voir lib/setIcon.ts. */
  icon: string | null;
  lesson: SetLesson | null;
  created_at: string;
  updated_at: string;
}

export interface VocabCard {
  id: string;
  set_id: string;
  term: string;
  definition: string;
  image_url: string | null;
  /** Prononciation (mp3) — présente surtout sur les cartes Embark. */
  audio_url?: string | null;
  position: number;
}

export type MasteryBox = 1 | 2 | 3 | 4 | 5;

export interface VocabProgress {
  id: string;
  user_id: string;
  card_id: string;
  box: MasteryBox;
  correct_count: number;
  wrong_count: number;
  last_seen_at: string;
}

export interface CardWithProgress extends VocabCard {
  progress: VocabProgress | null;
}

export type StudyMode = 'cards' | 'learn' | 'test' | 'match' | 'lesson' | 'coach' | 'errors';

export interface LessonTable {
  headers: string[];
  rows: string[][];
}

export interface LessonTip {
  title: string;
  body: string;
  /** Schéma affiché au-dessus du texte (réutilise l'URL d'une image de carte du même set). */
  image?: string;
}

export interface LessonQuickRefItem {
  term: string;
  category: string;
}

export interface SetLesson {
  intro: string;
  table: LessonTable;
  quickRef: LessonQuickRefItem[];
  story: {
    title: string;
    intro: string;
    text: string;
    outro: string;
  };
  tips: LessonTip[];
  warning: string;
}

export type QuestionType = 'qcm' | 'written' | 'truefalse';

/**
 * Comme Quizlet : la question interroge parfois terme→définition,
 * parfois définition→terme (ex: montrer une image/phrase et demander
 * le mot, plutôt que l'inverse).
 */
export type QuestionDirection = 'term-to-def' | 'def-to-term';

export interface QcmQuestion {
  type: 'qcm';
  card: VocabCard;
  direction: QuestionDirection;
  choices: string[];
  correctIndex: number;
}

export interface WrittenQuestion {
  type: 'written';
  card: VocabCard;
  direction: QuestionDirection;
}

export interface TrueFalseQuestion {
  type: 'truefalse';
  card: VocabCard;
  direction: QuestionDirection;
  shownAnswer: string;
  isCorrect: boolean;
}

export type Question = QcmQuestion | WrittenQuestion | TrueFalseQuestion;
