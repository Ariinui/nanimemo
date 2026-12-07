import { useState } from 'react';
import Home from '@/pages/Home';
import RevisionDashboard from '@/pages/RevisionDashboard';
import SetEditor from '@/components/SetEditor';
import { Toaster } from '@/components/ui/sonner';
import { FIXED_USER_ID } from '@/lib/constants';
import type { VocabSet } from '@/types/vocab';
import type { FolderId } from '@/pages/Home';

export default function App() {
  const [activeSet, setActiveSet] = useState<VocabSet | null>(null);
  const [openFolder, setOpenFolder] = useState<FolderId | null>(null);
  const [showRevisions, setShowRevisions] = useState(false);
  const [reviewCardIds, setReviewCardIds] = useState<string[] | null>(null);

  return (
    <>
      {activeSet ? (
        <SetEditor
          set={activeSet}
          userId={FIXED_USER_ID}
          reviewCardIds={reviewCardIds ?? undefined}
          onBack={() => { setActiveSet(null); setReviewCardIds(null); setShowRevisions(false); }}
        />
      ) : showRevisions ? (
        <RevisionDashboard
          userId={FIXED_USER_ID}
          onBack={() => setShowRevisions(false)}
          onOpenSet={(set, dueCardIds) => {
            setReviewCardIds(dueCardIds.length > 0 ? dueCardIds : null);
            setActiveSet(set);
          }}
        />
      ) : (
        <Home
          userId={FIXED_USER_ID}
          onOpenSet={setActiveSet}
          onOpenRevisions={() => setShowRevisions(true)}
          openFolder={openFolder}
          onOpenFolderChange={setOpenFolder}
        />
      )}
      <Toaster position="top-center" />
    </>
  );
}
