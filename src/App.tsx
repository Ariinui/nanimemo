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

  return (
    <>
      {activeSet ? (
        <SetEditor
          set={activeSet}
          userId={FIXED_USER_ID}
          onBack={() => { setActiveSet(null); setShowRevisions(false); }}
        />
      ) : showRevisions ? (
        <RevisionDashboard
          userId={FIXED_USER_ID}
          onBack={() => setShowRevisions(false)}
          onOpenSet={setActiveSet}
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
