import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getProfile, saveProfile } from '@/services/api/profileApi';
import { getHiddenSummary } from '@/services/api/jobsApi';
import { HIDE_REASON_LABEL } from '@/constants/jobs';
import { useToast } from '@/hooks/useToast';
import { useStats } from '@/hooks/useStats';
import { THEMES, useTheme } from '@/hooks/useTheme';
import TagInput from '@/components/TagInput';
import Icon from '@/components/Icon';
import ResumeImport from '@/features/profile/ResumeImport';

function SkillsEditor({ skills, onChange }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const name = draft.trim();
    if (name && !skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) onChange([...skills, { name, core: false }]);
    setDraft('');
  };
  return (
    <div>
      <div className="skill-list">
        {skills.map((s) => (
          <span key={s.name} className={`chip chip-edit ${s.core ? 'chip-core' : ''}`}>
            <button
              type="button"
              className="star"
              title={s.core ? 'Core skill (weighs 3×). Click to make secondary.' : 'Secondary skill. Click to make core.'}
              onClick={() => onChange(skills.map((x) => (x.name === s.name ? { ...x, core: !x.core } : x)))}
            >
              <Icon name="star" size={12} />
            </button>
            {s.name}
            <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onChange(skills.filter((x) => x.name !== s.name))}>
              <Icon name="x" size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="inline-add">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a skill, e.g. Kafka"
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} />
        <button type="button" className="btn btn-sm" onClick={add}><Icon name="plus" size={13} /> Add</button>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { toast } = useToast();
  const { bump, reload } = useStats();
  const { choice: theme, setTheme } = useTheme();
  const [p, setP] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [hidden, setHidden] = useState(null);
  const { hash } = useLocation();

  useEffect(() => {
    getProfile().then(setP).catch((e) => toast(e.message, { tone: 'bad' }));
    getHiddenSummary().then(setHidden).catch(() => {});
  }, [toast]);

  // Links such as /profile#hide-lists scroll to that section once the form is shown.
  const loaded = Boolean(p);
  useEffect(() => {
    if (loaded && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [loaded, hash]);

  const set = (k, v) => {
    setP((x) => ({ ...x, [k]: v }));
    setDirty(true);
  };

  // Suggestions taken from an uploaded resume: copied into the form, saved with the rest.
  const applyResume = (patch) => {
    if (!Object.keys(patch).length) return;
    setP((x) => ({ ...x, ...patch }));
    setDirty(true);
    toast('Copied into the form below. Review it, then press Save profile.', { tone: 'good' });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await saveProfile(p);
      setP(res.profile);
      setDirty(false);
      toast(`Profile saved. Re-scored ${res.rescored} jobs.`, { tone: 'good' });
      getHiddenSummary().then(setHidden).catch(() => {});
      bump();
      reload();
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setSaving(false);
    }
  };

  if (!p) return <div className="page"><div className="loading">Loading…</div></div>;

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Your profile</h1>
          <p className="muted">Used to score every job (0–100) and as search terms for keyword-based sources. Saving re-scores all jobs.</p>
        </div>
      </div>

      <form className="profile-form" onSubmit={save}>
        <div id="resume"><ResumeImport profile={p} onApply={applyResume} /></div>

        <section className="card">
          <div className="form-grid">
            <label>Name (optional)<input value={p.name || ''} onChange={(e) => set('name', e.target.value)} /></label>
            <label>Years of experience
              <input type="number" min="0" max="40" value={p.yearsExperience} onChange={(e) => set('yearsExperience', e.target.value)} />
            </label>
          </div>
        </section>

        <section className="card">
          <h2>Skills</h2>
          <p className="muted small">
            ★ marks a <strong>core</strong> skill: it counts 3× and gets extra weight when it appears in the job title. A job
            scores higher the more of its stack is on this list, so add everything you can work with.
          </p>
          <SkillsEditor skills={p.skills} onChange={(v) => set('skills', v)} />
        </section>

        <section className="card">
          <h2>Search keywords</h2>
          <p className="muted small">Sent to the sources that support search (Himalayas, Adzuna, Jooble, JSearch). Up to 10; the first 4–5 are used most.</p>
          <TagInput value={p.searchKeywords} onChange={(v) => set('searchKeywords', v)} max={10} />
        </section>

        <section className="card">
          <h2>Preferred job titles</h2>
          <p className="muted small">A title containing any of these gets up to 20 points.</p>
          <TagInput value={p.preferredTitles} onChange={(v) => set('preferredTitles', v)} />
        </section>

        <section className="card two-col">
          <div>
            <h2>Avoid keywords</h2>
            <p className="muted small">−5 if it's in the title, −2 if it's only in the description (−5 at most).</p>
            <TagInput value={p.avoidKeywords} onChange={(v) => set('avoidKeywords', v)} />
          </div>
          <div>
            <h2>Preferred cities</h2>
            <p className="muted small">+5 for work-from-office jobs in these cities.</p>
            <TagInput value={p.preferredCities} onChange={(v) => set('preferredCities', v)} placeholder="Bengaluru, Hyderabad, Pune…" />
          </div>
        </section>

        <section className="card" id="hide-lists">
          <h2>Hide lists</h2>
          <p className="muted small">
            Jobs that match are hidden automatically, now and after every refresh. They don't change any score. Remove an
            entry and those jobs come back. You can also add to these lists when you hide a job ("Wrong tech stack" or
            "Company").
          </p>
          <div className="two-col">
            <div>
              <h3>Companies</h3>
              <TagInput value={p.blockedCompanies || []} onChange={(v) => set('blockedCompanies', v)} placeholder="Company name…" />
            </div>
            <div>
              <h3>Words in the job title</h3>
              <TagInput value={p.hiddenTitleWords || []} onChange={(v) => set('hiddenTitleWords', v)} placeholder="React Native, .NET, PHP…" />
            </div>
          </div>
          {hidden && Object.keys(hidden).length > 0 && (
            <p className="muted small hidden-summary">
              Hidden now:{' '}
              {Object.entries(hidden)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n]) => `${n} ${HIDE_REASON_LABEL[k]?.toLowerCase() || k}`)
                .join(' · ')}{' '}
              · <Link to="/?hidden=1">Review hidden jobs</Link>
            </p>
          )}
        </section>

        <section className="card">
          <h2>Alerts</h2>
          <label className="range-row">
            Alert me about new jobs scoring at least <strong>{p.alertMinScore}</strong>
            <input type="range" min="30" max="95" step="5" value={p.alertMinScore} onChange={(e) => set('alertMinScore', Number(e.target.value))} />
          </label>
          <p className="muted small">The bell counts these. Turn on desktop notifications from the bell menu to get a pop-up after each auto-refresh.</p>
        </section>

        <section className="card" id="appearance">
          <h2>Appearance</h2>
          <p className="muted small">Light or dark mode. System follows your device. Saved on this device straight away; it isn't part of the profile.</p>
          <div className="segmented" role="radiogroup" aria-label="Appearance">
            {THEMES.map((t) => (
              <button key={t} type="button" role="radio" aria-checked={theme === t} className={theme === t ? 'active' : ''} onClick={() => setTheme(t)}>
                {t === 'light' && <Icon name="sun" size={15} />}
                {t === 'dark' && <Icon name="moon" size={15} />}
                {t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <div className="sticky-save">
          <span className="muted small">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
          <button className="btn btn-primary" disabled={saving || !dirty}>{saving ? 'Saving & re-scoring…' : 'Save profile'}</button>
        </div>
      </form>
    </div>
  );
}
