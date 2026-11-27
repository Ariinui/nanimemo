// Icône d'un set (colonne vocab_sets.icon) : « book:<couleur> », un emoji, ou null (aucune).
export const BOOK_COLORS = [
  { value: 'book:green', label: 'Livre vert', className: 'text-green-500' },
  { value: 'book:blue', label: 'Livre bleu', className: 'text-blue-500' },
  { value: 'book:red', label: 'Livre rouge', className: 'text-red-500' },
  { value: 'book:orange', label: 'Livre orange', className: 'text-orange-500' },
  { value: 'book:violet', label: 'Livre violet', className: 'text-violet-500' },
  { value: 'book:yellow', label: 'Livre jaune', className: 'text-yellow-400' },
];

export const EMOJI_GROUPS: { title: string; emojis: string[] }[] = [
  { title: 'École', emojis: ['✏️', '📝', '📚', '📐', '📏', '🧮', '➗', '🔢', '🎓', '🎒', '🏫', '📖'] },
  { title: 'Sciences', emojis: ['🧪', '🔬', '⚗️', '🧫', '💧', '🔥', '🌡️', '⚡', '🧲', '🧬', '🌱', '🌿', '🐾', '🫀', '🧠', '🔭', '🪐', '⚙️'] },
  { title: 'Histoire-géo', emojis: ['🌍', '🌎', '🗺️', '🧭', '🏛️', '🏺', '🦴', '🪨', '🏰', '⚔️', '📜', '⏳', '🌋', '🏔️', '🌊', '⚖️', '🤝', '🗳️'] },
  { title: 'Langues', emojis: ['🗣️', '💬', '🔤', '✍️', '📕', '🌺', '🇫🇷', '🇬🇧', '🇺🇸', '🇪🇸', '🇵🇫', '🇩🇪'] },
  { title: 'Arts et loisirs', emojis: ['🎨', '🖌️', '🎵', '🎸', '🎭', '🎬', '📷', '💻', '⚽', '🏀', '🏊', '🏃'] },
  { title: 'Divers', emojis: ['⭐', '❤️', '💡', '🎯', '✅', '❓', '🙏', '☀️', '🌙', '🐢', '🐬', '🥥'] },
];

/** Premier emoji saisi dans le champ libre, ou null si le texte n'en contient pas. */
export function firstEmoji(input: string): string | null {
  const segments = new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(input.trim());
  for (const { segment } of segments) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(segment)) return segment;
  }
  return null;
}
