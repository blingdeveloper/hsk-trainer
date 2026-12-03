import { href } from '../../lib/router';

/** Switch between practising single characters and whole words. */
export default function CharsWordsTabs({ current }: { current: 'characters' | 'words' }) {
  const tabs = [
    { id: 'characters', label: 'Characters', to: href({ name: 'characters' }) },
    { id: 'words', label: 'Words', to: href({ name: 'words' }) },
  ] as const;
  return (
    <nav className="flex gap-1 rounded-full bg-paper p-1 sm:max-w-xs" aria-label="Practise characters or words">
      {tabs.map((t) => (
        <a
          key={t.id}
          href={t.to}
          aria-current={current === t.id ? 'page' : undefined}
          className={`min-h-11 flex-1 rounded-full px-3 py-2 text-center text-sm transition ${current === t.id ? 'bg-card font-medium shadow-[var(--shadow-soft)]' : 'text-muted hover:text-ink'}`}
        >
          {t.label}
        </a>
      ))}
    </nav>
  );
}
