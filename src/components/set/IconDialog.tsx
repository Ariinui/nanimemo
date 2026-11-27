import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import IconPicker from '@/components/set/IconPicker';
import { updateSetIcon } from '@/lib/vocabApi';

interface IconDialogProps {
  setId: string;
  current: string | null;
  onSaved: (icon: string | null) => void;
  onClose: () => void;
}

export default function IconDialog({ setId, current, onSaved, onClose }: IconDialogProps) {
  const [icon, setIcon] = useState(current);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateSetIcon(setId, icon);
      onSaved(icon);
      onClose();
    } catch {
      toast.error("Impossible d'enregistrer l'icône. Réessayez.");
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Icône du set</DialogTitle>
        </DialogHeader>
        <IconPicker value={icon} onChange={setIcon} />
        <DialogFooter>
          <Button variant="outline" className="h-11" onClick={onClose}>Annuler</Button>
          <Button className="h-11" onClick={save} disabled={saving}>
            {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : 'Enregistrer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
