import { useCallback, useEffect, useState } from 'react';
import { addCompany, listCompanies, removeCompany, updateCompany } from '@/services/api/companiesApi';
import { useToast } from '@/hooks/useToast';
import Icon from '@/components/Icon';

const looksLikeUrl = (text) => /[/]|\.(com|co|io|in)\b/i.test(text);

/**
 * The companies whose careers boards are read: add one by pasting its careers-page URL, switch one
 * off, or remove one you added. `onFetch(boardKey)` fetches that board now; `onChanged()` tells the
 * page its source counts are out of date.
 */
export default function CompanyManager({ running, onFetch, onChanged, reloadKey }) {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [input, setInput] = useState('');
  const [board, setBoard] = useState('');
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => listCompanies().then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const isUrl = looksLikeUrl(input);

  const add = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    if (!isUrl && !board) {
      toast('Paste the careers-page URL, or choose which board the company id belongs to.', { tone: 'bad' });
      return;
    }
    setAdding(true);
    try {
      const { company, check } = await addCompany(isUrl ? { url: text } : { ats: board, slug: text });
      setInput('');
      await load();
      onChanged?.();
      const found = check.relevant
        ? `${check.relevant} of its ${check.total} open roles are in India or remote`
        : `none of its ${check.total} open roles are in India or remote right now`;
      toast(`Added ${company.name}: ${found}.`, {
        tone: check.relevant ? 'good' : undefined,
        duration: 9000,
        action: check.relevant && !running ? { label: 'Fetch now', onClick: () => onFetch(company.ats) } : undefined,
      });
    } catch (err) {
      toast(err.message, { tone: 'bad', duration: 8000 });
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (c) => {
    setBusyId(c.id);
    try {
      const res = await updateCompany(c.id, { enabled: !c.enabled });
      await load();
      onChanged?.();
      toast(
        res.company.enabled
          ? `${c.name} is back on. Its jobs return with the next refresh.`
          : `${c.name} switched off${res.removedJobs ? ` and ${res.removedJobs} of its jobs removed` : ''}.`,
      );
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c) => {
    setBusyId(c.id);
    try {
      const res = await removeCompany(c.id);
      await load();
      onChanged?.();
      toast(`Removed ${c.name}${res.removedJobs ? ` and ${res.removedJobs} of its jobs` : ''}.`);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusyId(null);
    }
  };

  if (error) return <p className="error">Could not load the company list: {error}</p>;
  if (!data) return <div className="loading">Loading…</div>;

  const q = filter.trim().toLowerCase();
  const shown = data.companies.filter((c) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q));
  const on = data.companies.filter((c) => c.enabled).length;

  return (
    <section className="card company-manager">
      <form className="company-add" onSubmit={add}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Paste a careers-page URL, e.g. https://jobs.lever.co/acme"
          aria-label="Careers-page URL or company id"
        />
        {!isUrl && input.trim() && (
          <select value={board} onChange={(e) => setBoard(e.target.value)} aria-label="Board">
            <option value="">Which board?</option>
            {data.boards.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
          </select>
        )}
        <button className="btn btn-primary" disabled={adding || !input.trim()}>
          <Icon name="plus" size={14} /> {adding ? 'Checking the board…' : 'Add company'}
        </button>
      </form>
      <p className="muted small">
        Works with: {data.boards.map((b) => b.boardUrl).join(' · ')}. Open the company's careers page, click any job, and copy
        the address. The board is checked before the company is saved.
      </p>

      <div className="company-tools">
        <span className="muted small">{on} of {data.companies.length} companies switched on</span>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a company…" aria-label="Find a company" />
      </div>

      {data.boards.map((b) => {
        const list = shown.filter((c) => c.ats === b.key);
        if (!list.length) return null;
        const jobs = list.reduce((n, c) => n + c.jobCount, 0);
        return (
          <details key={b.key} className="company-group" open={Boolean(q) || list.some((c) => !c.builtIn)}>
            <summary>
              <strong>{b.name}</strong>
              <span className="muted small"> · {list.filter((c) => c.enabled).length} on · {jobs} {jobs === 1 ? 'job' : 'jobs'}</span>
            </summary>
            <ul className="company-rows">
              {list.map((c) => (
                <li key={c.id} className={c.enabled ? '' : 'is-off'}>
                  <label className="company-toggle" title={c.enabled ? 'Switch off: stop reading this company and remove its jobs' : 'Switch on'}>
                    <input type="checkbox" checked={c.enabled} disabled={busyId === c.id} onChange={() => toggle(c)} />
                    <span className="company-name">{c.name}</span>
                  </label>
                  <span className="muted small company-slug" title={c.slug}>{c.slug}</span>
                  <span className="small company-count">{c.enabled ? `${c.jobCount} ${c.jobCount === 1 ? 'job' : 'jobs'}` : 'off'}</span>
                  {c.builtIn ? (
                    <span className="muted small company-kind">built-in</span>
                  ) : (
                    <button className="btn btn-danger btn-sm" disabled={busyId === c.id} onClick={() => remove(c)} title="Remove this company and its jobs">
                      <Icon name="trash" size={13} /> Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        );
      })}
      {q && !shown.length && <p className="muted small">No company matches "{filter}".</p>}
    </section>
  );
}
