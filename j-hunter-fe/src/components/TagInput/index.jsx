import { useState } from 'react';
import Icon from '@/components/Icon';

/** Editable list of short strings (Enter or comma to add). */
export default function TagInput({ value = [], onChange, placeholder = 'Type and press Enter', max }) {
  const [draft, setDraft] = useState('');

  const add = (raw) => {
    const items = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const next = [...value];
    for (const it of items) if (!next.some((v) => v.toLowerCase() === it.toLowerCase())) next.push(it);
    onChange(max ? next.slice(0, max) : next);
    setDraft('');
  };

  return (
    <div className="tag-input">
      {value.map((v) => (
        <span key={v} className="chip chip-edit">
          {v}
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
            <Icon name="x" size={12} />
          </button>
        </span>
      ))}
      <input
        value={draft}
        placeholder={max && value.length >= max ? `Max ${max}` : placeholder}
        disabled={Boolean(max && value.length >= max)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ',') && draft.trim()) {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft.trim() && add(draft)}
      />
    </div>
  );
}
