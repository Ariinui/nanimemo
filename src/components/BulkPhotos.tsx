import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ImagePlus, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import StudyTopBar from '@/components/study/StudyTopBar';
import { ImageSaveError, saveCardImageBlob } from '@/lib/cardImages';
import type { VocabCard } from '@/types/vocab';

// Plusieurs photos de la galerie → une par carte, dans l'ordre. Avant l'enregistrement,
// un écran de contrôle permet d'échanger (toucher 2 photos), retirer ou placer les photos en trop.

interface BulkPhotosProps {
  /** Cartes à remplir, dans l'ordre (photo 1 → carte 1…). */
  cards: VocabCard[];
  files: File[];
  onSaved: (cardId: string, url: string) => void;
  /** Fin : ids des cartes enregistrées (vide si annulé). */
  onDone: (savedIds: string[]) => void;
}

interface Photo {
  key: string;
  file: File;
  url: string;
}

/** Emplacement : index de carte (0…n-1) ou « attente » (photo non placée). */
type Slot = { kind: 'card'; index: number } | { kind: 'tray'; index: number };

export default function BulkPhotos({ cards, files, onSaved, onDone }: BulkPhotosProps) {
  const photos = useMemo<Photo[]>(
    () => files.map((file, i) => ({ key: `${i}-${file.name}-${file.size}`, file, url: URL.createObjectURL(file) })),
    [files],
  );
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  // assigned[i] = photo de la carte i (ou null) ; tray = photos non placées
  const [assigned, setAssigned] = useState<(Photo | null)[]>(() => cards.map((_, i) => photos[i] ?? null));
  const [tray, setTray] = useState<Photo[]>(() => photos.slice(cards.length));
  const [selected, setSelected] = useState<Slot | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const toSave = cards.map((c, i) => ({ card: c, photo: assigned[i] })).filter((x) => x.photo && !savedIds.includes(x.card.id));
  const count = toSave.length;

  const photoAt = (s: Slot) => (s.kind === 'card' ? assigned[s.index] : tray[s.index]) ?? null;
  const same = (a: Slot | null, b: Slot) => a !== null && a.kind === b.kind && a.index === b.index;

  /** 1er toucher = sélection ; 2e toucher = échange (ou dépose sur une carte vide). */
  const tap = (slot: Slot) => {
    if (saving) return;
    if (!selected) {
      if (photoAt(slot)) setSelected(slot);
      return;
    }
    if (same(selected, slot)) {
      setSelected(null);
      return;
    }
    const a = photoAt(selected);
    const b = photoAt(slot);
    const nextAssigned = [...assigned];
    let nextTray = [...tray];
    const put = (s: Slot, p: Photo | null) => {
      if (s.kind === 'card') nextAssigned[s.index] = p;
      else nextTray[s.index] = p as Photo;
    };
    put(selected, b);
    put(slot, a);
    nextTray = nextTray.filter(Boolean);
    setAssigned(nextAssigned);
    setTray(nextTray);
    setSelected(null);
  };

  const unassign = (index: number) => {
    const p = assigned[index];
    if (!p || saving) return;
    setAssigned((arr) => arr.map((x, i) => (i === index ? null : x)));
    setTray((t) => [...t, p]);
    setSelected(null);
  };

  const save = async () => {
    if (saving || count === 0) return;
    setSaving(true);
    setSelected(null);
    setDone(0);
    const nextErrors: Record<string, string> = {};
    const ok: string[] = [];
    let next = 0;
    const worker = async () => {
      while (next < toSave.length) {
        const { card, photo } = toSave[next++];
        try {
          const url = await saveCardImageBlob(card, photo!.file);
          onSaved(card.id, url);
          ok.push(card.id);
        } catch (err) {
          nextErrors[card.id] = err instanceof ImageSaveError ? err.message : 'Enregistrement impossible (réseau).';
        }
        setDone((d) => d + 1);
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, toSave.length) }, worker));
    const allSaved = [...savedIds, ...ok];
    setSavedIds(allSaved);
    setErrors(nextErrors);
    setSaving(false);
    if (Object.keys(nextErrors).length === 0) onDone(allSaved);
  };

  const failed = Object.keys(errors).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Placer mes photos sur les cartes"
      className="fixed inset-0 z-[60] flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col gap-2.5 px-3 pb-3 pt-2">
        <StudyTopBar
          onBack={() => !saving && onDone(savedIds)}
          right={<span className="w-14 shrink-0 text-right text-sm font-medium tabular-nums text-muted-foreground">{photos.length} 📷</span>}
        >
          <p className="truncate text-center text-base font-semibold">Mes photos</p>
        </StudyTopBar>

        <p className="shrink-0 text-center text-sm text-muted-foreground" aria-live="polite">
          {saving
            ? `Enregistrement… ${done} / ${count}`
            : failed > 0
              ? <span className="text-destructive">{failed} photo{failed > 1 ? 's' : ''} non enregistrée{failed > 1 ? 's' : ''} : change-la ou réessaie.</span>
              : selected
                ? 'Touche une autre photo ou une carte pour échanger.'
                : 'Touche 2 photos pour les échanger.'}
        </p>

        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain">
          {cards.map((card, i) => {
            const photo = assigned[i];
            const isSel = same(selected, { kind: 'card', index: i });
            const isSaved = savedIds.includes(card.id);
            return (
              <li key={card.id} className="flex min-w-0 items-center gap-3 rounded-2xl border bg-card p-2">
                <span className="w-6 shrink-0 text-center text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-base font-semibold leading-snug">{card.term}</p>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{card.definition}</p>
                  {errors[card.id] && <p className="text-xs text-destructive">{errors[card.id]}</p>}
                  {isSaved && <p className="text-xs text-primary">Enregistrée ✓</p>}
                </div>
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => !isSaved && tap({ kind: 'card', index: i })}
                    disabled={saving || isSaved}
                    aria-label={photo ? `Photo de « ${card.term} »` : `Placer une photo sur « ${card.term} »`}
                    aria-pressed={isSel}
                    className={`flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border-2 bg-secondary transition-all active:scale-95 ${
                      isSel ? 'border-primary ring-2 ring-primary/50' : photo ? 'border-transparent' : 'border-dashed border-muted-foreground/40'
                    }`}
                  >
                    {photo ? (
                      <img src={photo.url} alt="" className="h-full w-full object-cover" />
                    ) : selected ? (
                      <ArrowLeftRight className="h-5 w-5 text-primary" />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-muted-foreground" />
                    )}
                  </button>
                  {photo && !saving && !isSaved && (
                    <button
                      type="button"
                      onClick={() => unassign(i)}
                      aria-label={`Retirer la photo de « ${card.term} »`}
                      className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border bg-background shadow"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {tray.length > 0 && (
          <div className="shrink-0">
            <p className="mb-1 text-xs text-muted-foreground">
              Non placées ({tray.length}) : touche-en une puis une carte
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {tray.map((p, i) => {
                const isSel = same(selected, { kind: 'tray', index: i });
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => tap({ kind: 'tray', index: i })}
                    disabled={saving}
                    aria-label={`Photo non placée ${i + 1}`}
                    aria-pressed={isSel}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 ${isSel ? 'border-primary ring-2 ring-primary/50' : 'border-transparent'}`}
                  >
                    <img src={p.url} alt="" className="h-full w-full object-cover" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Button className="h-14 shrink-0 gap-2 text-base" onClick={() => void save()} disabled={saving || count === 0}>
          {saving && <LoaderCircle className="h-5 w-5 animate-spin" />}
          {saving ? `${done} / ${count}` : count === 0 ? 'Aucune photo placée' : `Enregistrer ${count} photo${count > 1 ? 's' : ''}`}
        </Button>
      </div>
    </div>
  );
}
