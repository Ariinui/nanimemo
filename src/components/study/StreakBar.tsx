import { useState } from 'react';
import { Flame, Zap } from 'lucide-react';
import { getStreakInfo } from '@/lib/streak';

export default function StreakBar() {
  const [info] = useState(() => getStreakInfo());
  const pct = Math.min(100, (info.xpInLevel / info.xpForNext) * 100);
  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border bg-card px-3 py-2">
      <div className={`flex shrink-0 items-center gap-1.5 font-bold ${info.studiedToday ? 'text-warning' : 'text-muted-foreground'}`} title="Jours d'étude d'affilée">
        <Flame className="h-5 w-5" />
        <span>{info.streak}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1 font-semibold text-foreground">
            <Zap className="h-3.5 w-3.5 text-primary" /> Niveau {info.level}
          </span>
          <span>
            {info.xpInLevel} / {info.xpForNext} XP
          </span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="bg-brand-gradient h-full rounded-full" style={{ width: `${pct}%` }} />
        </div>
      </div>
      {!info.studiedToday && <span className="shrink-0 text-xs text-muted-foreground">Étudie pour la garder</span>}
    </div>
  );
}
