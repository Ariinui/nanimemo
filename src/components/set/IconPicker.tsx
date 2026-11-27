import { useState } from 'react';
import { Input } from '@/components/ui/input';
import SetIcon from '@/components/set/SetIcon';
import { BOOK_COLORS, EMOJI_GROUPS, firstEmoji } from '@/lib/setIcon';

interface IconPickerProps {
  value: string | null;
  onChange: (icon: string | null) => void;
}

const cell = (selected: boolean) =>
  `flex h-11 items-center justify-center rounded-xl border text-2xl leading-none transition-colors ${
    selected ? 'border-primary bg-primary/20 ring-2 ring-primary' : 'border-transparent bg-white/5 hover:bg-white/10'
  }`;

const isListed = (icon: string) =>
  icon.startsWith('book:') || EMOJI_GROUPS.some((g) => g.emojis.includes(icon));

export default function IconPicker({ value, onChange }: IconPickerProps) {
  const [custom, setCustom] = useState(value && !isListed(value) ? value : '');

  const handleCustom = (text: string) => {
    const emoji = firstEmoji(text);
    setCustom(emoji ?? text);
    if (emoji) onChange(emoji);
  };

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          Icône <SetIcon icon={value} />
        </p>
        <button
          type="button"
          aria-pressed={value === null}
          onClick={() => onChange(null)}
          className={`h-11 rounded-xl border px-3 text-sm font-semibold ${
            value === null ? 'border-primary bg-primary/20 ring-2 ring-primary' : 'bg-white/5'
          }`}
        >
          Sans icône
        </button>
      </div>

      <div className="max-h-[38dvh] space-y-3 overflow-y-auto p-0.5">
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Livres</p>
          <div className="grid grid-cols-6 gap-1">
            {BOOK_COLORS.map((b) => (
              <button
                key={b.value}
                type="button"
                aria-label={b.label}
                aria-pressed={value === b.value}
                onClick={() => onChange(b.value)}
                className={cell(value === b.value)}
              >
                <SetIcon icon={b.value} />
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Autre emoji (clavier du téléphone)</p>
          <Input
            value={custom}
            onChange={(e) => handleCustom(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder="Tapez un emoji"
            aria-label="Autre emoji"
            className="h-11"
          />
        </div>

        {EMOJI_GROUPS.map((g) => (
          <div key={g.title}>
            <p className="mb-1.5 text-xs text-muted-foreground">{g.title}</p>
            <div className="grid grid-cols-6 gap-1">
              {g.emojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={emoji}
                  aria-pressed={value === emoji}
                  onClick={() => onChange(emoji)}
                  className={cell(value === emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
