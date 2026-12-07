import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import ImportDialog from '@/components/ImportDialog';
import FlashcardMode from '@/components/FlashcardMode';
import LearnMode from '@/components/LearnMode';
import TestMode from '@/components/TestMode';
import MatchMode from '@/components/MatchMode';
import LessonMode from '@/components/LessonMode';
import CoachMode from '@/components/CoachMode';
import ErrorsMode from '@/components/ErrorsMode';
import ImageWizard from '@/components/ImageWizard';
import SetOverview from '@/components/set/SetOverview';
import IconDialog from '@/components/set/IconDialog';
import ModeTabs, { MODE_TABS } from '@/components/study/ModeTabs';
import { forgetCardStar, forgetSetLocalData } from '@/lib/setProgress';
import { cardsNeedingImage, deleteCardWithImage, deleteSetWithImages, removeCardImage, removeImagesFromCards } from '@/lib/cardImages';
import { fetchCards, fetchProgress, insertCards } from '@/lib/vocabApi';
import type { VocabCard, VocabProgress, VocabSet, StudyMode } from '@/types/vocab';

interface SetEditorProps {
  set: VocabSet;
  userId: string;
  onBack: () => void;
  reviewCardIds?: string[];
}

export default function SetEditor({ set, userId, onBack, reviewCardIds }: SetEditorProps) {
  const [lesson, setLesson] = useState(set.lesson);
  const [icon, setIcon] = useState(set.icon);
  const [iconOpen, setIconOpen] = useState(false);
  const [cards, setCards] = useState<VocabCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<Map<string, VocabProgress>>(new Map());
  const [importOpen, setImportOpen] = useState(false);
  const [mode, setMode] = useState<StudyMode | null>(null);
  const [wizardCards, setWizardCards] = useState<VocabCard[] | null>(null);

  const loadCards = async () => {
    setLoading(true);
    try {
      const data = await fetchCards(set.id);
      setCards(data);
    } catch {
      toast.error('Impossible de charger les cartes. Vérifiez votre connexion.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set.id]);

  useEffect(() => {
    if (!loading && reviewCardIds?.length) setMode('cards');
  }, [loading, reviewCardIds]);

  // Progression (Pas encore étudiée / En cours / Maîtrisés) : rechargée à chaque retour sur la page du set
  useEffect(() => {
    if (mode !== null || cards.length === 0) return;
    let cancelled = false;
    fetchProgress(userId, cards.map((c) => c.id))
      .then((map) => {
        if (!cancelled) setProgress(map);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [cards, mode, userId]);

  const handleImport = async (rows: { term: string; definition: string }[]) => {
    if (rows.length === 0) return;
    try {
      await insertCards(set.id, rows, cards.length);
      await loadCards();
      toast.success(`${rows.length} carte${rows.length !== 1 ? 's' : ''} importée${rows.length !== 1 ? 's' : ''}.`);
    } catch {
      toast.error("L'import a échoué. Réessayez.");
    }
  };

  const handleDeleteCard = async (card: VocabCard) => {
    if (!window.confirm(`Supprimer la carte "${card.term}" ?`)) return;
    try {
      const leftover = await deleteCardWithImage(card);
      forgetCardStar(set.id, card.id);
      if (leftover > 0) toast.warning('Carte supprimée, mais une image n’a pas pu être effacée du stockage : elle sera nettoyée automatiquement.');
      setCards((prev) => prev.filter((c) => c.id !== card.id));
    } catch {
      toast.error('La suppression a échoué.');
    }
  };

  const needingImage = cardsNeedingImage(cards);
  const studyCards = reviewCardIds ? cards.filter((card) => reviewCardIds.includes(card.id)) : cards;

  const handleImageSaved = (cardId: string, url: string) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, image_url: url } : c)));
  };

  const removeImage = async (card: VocabCard) => {
    try {
      await removeCardImage(card);
      setCards((prev) => prev.map((c) => (c.id === card.id ? { ...c, image_url: null } : c)));
    } catch {
      toast.error("Impossible de retirer l'image.");
    }
  };

  const removeAllImages = async () => {
    const withImage = cards.filter((c) => c.image_url);
    if (withImage.length === 0) return;
    if (!window.confirm(`Retirer les images des ${withImage.length} carte(s) de ce set ? Les cartes sont gardées.`)) return;
    try {
      const leftover = await removeImagesFromCards(withImage);
      setCards((prev) => prev.map((c) => ({ ...c, image_url: null })));
      toast.success(`${withImage.length} image${withImage.length !== 1 ? 's' : ''} retirée${withImage.length !== 1 ? 's' : ''}.`);
      if (leftover > 0) toast.warning(`${leftover} fichier(s) n’ont pas pu être effacés du stockage : ils seront nettoyés automatiquement.`);
    } catch {
      toast.error('Impossible de retirer les images.');
    }
  };

  const handleDeleteSet = async () => {
    if (!window.confirm(`Supprimer définitivement le set "${set.title}" et ses ${cards.length} carte(s) ?`)) return;
    try {
      const leftover = await deleteSetWithImages(set.id);
      forgetSetLocalData(set.id);
      if (leftover > 0) toast.warning(`Set supprimé, mais ${leftover} image(s) n’ont pas pu être effacées du stockage : elles seront nettoyées automatiquement.`);
      onBack();
    } catch {
      toast.error('La suppression du set a échoué.');
    }
  };

  if (mode === 'coach') {
    return <CoachMode title={set.title} cards={cards} lesson={lesson} onBack={() => setMode(null)} />;
  }

  if (mode === 'errors') {
    return (
      <div className="flex flex-1 flex-col">
        <ErrorsMode cards={cards} progress={progress} userId={userId} onBack={() => setMode(null)} />
      </div>
    );
  }

  if (mode) {
    const close = () => setMode(null);
    return (
      <div className="flex flex-1 flex-col">
        <ModeTabs
          active={mode}
          onChange={setMode}
          disabledModes={studyCards.length === 0 ? MODE_TABS.filter((b) => b.mode !== 'lesson').map((b) => b.mode) : []}
        />
        <div key={mode} className="anim-fade-up flex flex-1 flex-col">
          {mode === 'cards' && <FlashcardMode cards={studyCards} userId={userId} onBack={close} />}
          {mode === 'learn' && <LearnMode cards={studyCards} userId={userId} onBack={close} />}
          {mode === 'match' && <MatchMode cards={studyCards} onBack={close} />}
          {mode === 'test' && <TestMode cards={studyCards} onBack={close} />}
          {mode === 'lesson' && (
            <LessonMode set={{ ...set, lesson }} onBack={close} onLessonUpdated={setLesson} />
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <SetOverview
        set={{ ...set, icon }}
        cards={cards}
        loading={loading}
        progress={progress}
        needingImageCount={needingImage.length}
        onBack={onBack}
        onOpenMode={setMode}
        onImport={() => setImportOpen(true)}
        onAddImages={() => setWizardCards(needingImage)}
        onChangeImage={(card) => setWizardCards([card])}
        onRemoveImage={removeImage}
        imageCount={cards.filter((c) => c.image_url).length}
        onRemoveAllImages={removeAllImages}
        onDeleteCard={handleDeleteCard}
        onDeleteSet={handleDeleteSet}
        onChangeIcon={() => setIconOpen(true)}
      />

      {iconOpen && (
        <IconDialog setId={set.id} current={icon} onSaved={setIcon} onClose={() => setIconOpen(false)} />
      )}

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} onImport={handleImport} />

      {wizardCards && (
        <ImageWizard cards={wizardCards} onSaved={handleImageSaved} onClose={() => setWizardCards(null)} />
      )}
    </>
  );
}
