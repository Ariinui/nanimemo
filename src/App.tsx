import { useState } from 'react';
import Home from '@/pages/Home';
import CoachDashboard from '@/pages/CoachDashboard';
import SetEditor from '@/components/SetEditor';
import { Toaster } from '@/components/ui/sonner';
import { FIXED_USER_ID } from '@/lib/constants';
import type { VocabSet } from '@/types/vocab';
import type { FolderId } from '@/pages/Home';

export default function App() {
  const [activeSet, setActiveSet] = useState<VocabSet | null>(null);
  const [openFolder, setOpenFolder] = useState<FolderId | null>(null);
  const [showCoach, setShowCoach] = useState(false);
  const [reviewCardIds, setReviewCardIds] = useState<string[] | null>(null);

  return (
    <>
      {activeSet ? (
        <SetEditor
          set={activeSet}
          userId={FIXED_USER_ID}
          reviewCardIds={reviewCardIds ?? undefined}
          onBack={() => { setActiveSet(null); setReviewCardIds(null); setShowCoach(false); }}
        />
      ) : showCoach ? (
        <CoachDashboard
          userId={FIXED_USER_ID}
          onBack={() => setShowCoach(false)}
          onOpenSet={(set, dueCardIds) => {
            setReviewCardIds(dueCardIds.length > 0 ? dueCardIds : null);
            setActiveSet(set);
          }}
        />
      ) : (
        <Home
          userId={FIXED_USER_ID}
          onOpenSet={setActiveSet}
          onOpenCoach={() => setShowCoach(true)}
          openFolder={openFolder}
          onOpenFolderChange={setOpenFolder}
        />
      )}
      <Toaster position="top-center" />
    </>
  );
}
