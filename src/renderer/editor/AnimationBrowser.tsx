import { useState } from 'react';
import { ANIMATION_CATEGORIES, listAnimations, type RegisteredAnimation } from '../animations';

function matches(a: RegisteredAnimation, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  return [a.name, a.summary, a.description].some((s) => s.toLowerCase().includes(q));
}

/**
 * Every animation, under the heading its definition chose, with a search box.
 * A new animation lists itself here; nothing in the editor needs to change.
 */
export function AnimationBrowser({ onChoose }: { onChoose: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const all = listAnimations();
  const found = all.filter((a) => matches(a, query.trim()));
  const groups = ANIMATION_CATEGORIES.map((c) => ({
    ...c,
    items: found.filter((a) => a.category === c.id),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="anim-browser" data-testid="animation-browser">
      <input
        className="anim-search"
        type="search"
        autoFocus
        placeholder={`Search ${all.length} animations`}
        aria-label="Search animations"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          const first = found[0];
          if (e.key === 'Enter' && first) onChoose(first.id);
          // Typing must not reach the editor's shortcuts (Delete, arrows).
          e.stopPropagation();
        }}
      />
      <div className="anim-groups">
        {groups.length === 0 && (
          <p className="hint">Nothing matches “{query.trim()}”. Try a word like garden or notes.</p>
        )}
        {groups.map((g) => (
          <section key={g.id} className="anim-group">
            <h4>
              {g.title} <span>{g.hint}</span>
            </h4>
            {g.items.map((a) => (
              <button
                key={a.id}
                className="anim-option"
                data-testid={`animation-option-${a.id}`}
                title={a.description}
                onClick={() => onChoose(a.id)}
              >
                <span className="anim-name">{a.name}</span>
                <span className="anim-summary">{a.summary}</span>
                {a.inputs.includes('audio') && (
                  <span className="anim-sound" title="Can follow the music or the sound input">
                    sound
                  </span>
                )}
              </button>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
