import type { VocabCard, VocabProgress } from '@/types/vocab';

/** Cartes ratées pas encore maîtrisées : les plus fragiles d'abord. */
export function errorCards(cards: VocabCard[], progress: Map<string, VocabProgress>): VocabCard[] {
  return cards
    .filter((c) => {
      const p = progress.get(c.id);
      return !!p && p.wrong_count > 0 && p.box < 5;
    })
    .sort((a, b) => {
      const pa = progress.get(a.id)!;
      const pb = progress.get(b.id)!;
      return pa.box - pb.box || pb.wrong_count - pa.wrong_count;
    });
}
