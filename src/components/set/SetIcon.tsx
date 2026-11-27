import { BookOpen } from 'lucide-react';
import { BOOK_COLORS } from '@/lib/setIcon';

export default function SetIcon({ icon }: { icon: string | null | undefined }) {
  if (!icon) return null;
  if (icon.startsWith('book:')) {
    const color = BOOK_COLORS.find((b) => b.value === icon)?.className ?? 'text-muted-foreground';
    return <BookOpen className={`h-5 w-5 shrink-0 ${color}`} aria-hidden="true" />;
  }
  return (
    <span className="shrink-0 text-2xl leading-none" aria-hidden="true">
      {icon}
    </span>
  );
}
