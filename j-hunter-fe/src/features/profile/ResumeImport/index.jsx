import { useEffect, useRef, useState } from 'react';
import { readResume } from '@/services/api/profileApi';
import { useToast } from '@/hooks/useToast';
import Icon from '@/components/Icon';

const MAX_BYTES = 5 * 1024 * 1024;
const yrs = (n) => `${n} ${n === 1 ? 'year' : 'years'}`;
const monthYear = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

/**
 * Upload a resume and pick what to copy into the profile. The file is read by the backend and not
 * stored. `onApply(patch)` receives { name?, yearsExperience?, skills? }: the Profile page copies it
 * into its form; the Jobs page's CV card saves it straight away.
 *
 *   initialFile  a file chosen elsewhere (the Jobs page's drop zone): read it at once
 *   bare         no card or upload button around the suggestions (inside a dialog)
 *   applyLabel   the apply button's text; onDiscard is called by Discard
 */
export default function ResumeImport({ profile, onApply, initialFile = null, bare = false, applyLabel, onDiscard }) {
  const { toast } = useToast();
  const fileRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [result, setResult] = useState(null);
  const [fileName, setFileName] = useState('');
  const [picked, setPicked] = useState({});
  const [core, setCore] = useState({});
  const [takeName, setTakeName] = useState(false);
  const [takeYears, setTakeYears] = useState(false);

  const choose = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (file) readFile(file);
  };

  async function readFile(file) {
    if (file.size > MAX_BYTES) {
      toast('That file is larger than 5 MB.', { tone: 'bad' });
      return;
    }
    setReading(true);
    try {
      const res = await readResume(file);
      const fresh = res.skills.filter((s) => !s.inProfile);
      setResult(res);
      setFileName(file.name);
      setPicked(Object.fromEntries(fresh.map((s) => [s.name, true])));
      setCore(Object.fromEntries(fresh.map((s) => [s.name, s.suggestCore])));
      setTakeName(Boolean(res.name) && !profile.name);
      setTakeYears(res.years.suggested !== null && res.years.suggested !== Number(profile.yearsExperience));
    } catch (err) {
      toast(err.message, { tone: 'bad', duration: 8000 });
      if (bare) onDiscard?.(); // nothing to show in the dialog
    } finally {
      setReading(false);
    }
  }

  // A file handed over by the Jobs page: read it once, when this opens.
  const started = useRef(false);
  useEffect(() => {
    if (initialFile && !started.current) {
      started.current = true;
      readFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const fresh = result?.skills.filter((s) => !s.inProfile) || [];
  const known = result?.skills.filter((s) => s.inProfile) || [];
  const chosen = fresh.filter((s) => picked[s.name]);
  const nothing = !chosen.length && !takeName && !takeYears;

  const apply = () => {
    const patch = {};
    if (takeName) patch.name = result.name;
    if (takeYears) patch.yearsExperience = result.years.suggested;
    if (chosen.length) patch.skills = [...profile.skills, ...chosen.map((s) => ({ name: s.name, core: Boolean(core[s.name]) }))];
    onApply(patch);
    setResult(null);
  };

  const discard = () => {
    setResult(null);
    onDiscard?.();
  };

  return (
    <section className={bare ? 'resume-import bare' : 'card resume-import'}>
      {bare && reading && <p className="muted">Reading your CV…</p>}
      {!bare && (
      <div className="resume-head">
        <div>
          <h2>Fill from your resume</h2>
          <p className="muted small">
            Upload a PDF or DOCX. J-Hunter reads the skills, years of experience and name from it and lets you choose what to
            copy into this form. The file isn't stored.
          </p>
        </div>
        <input ref={fileRef} type="file" hidden accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" onChange={choose} />
        <button type="button" className="btn" disabled={reading} onClick={() => fileRef.current?.click()}>
          <Icon name="plus" size={14} /> {reading ? 'Reading…' : result ? 'Choose another file' : 'Upload resume'}
        </button>
      </div>
      )}

      {result && (
        <div className="resume-result">
          <p className="small"><strong>{fileName}</strong> <span className="muted">· {result.skills.length} skills found</span></p>

          {result.name && (
            <label className="resume-row">
              <input type="checkbox" checked={takeName} onChange={(e) => setTakeName(e.target.checked)} />
              <span>Name: <strong>{result.name}</strong></span>
            </label>
          )}

          {result.years.suggested !== null ? (
            <label className="resume-row">
              <input type="checkbox" checked={takeYears} onChange={(e) => setTakeYears(e.target.checked)} />
              <span>
                Years of experience: <strong>{result.years.suggested}</strong>{' '}
                <span className="muted">
                  (now {profile.yearsExperience})
                  {result.years.stated !== null && ` · the resume says ${yrs(result.years.stated)}`}
                  {result.years.fromDates !== null &&
                    ` · the work-history dates add up to ${yrs(result.years.fromDates)} (${result.years.ranges.map((r) => `${monthYear(r.from)} – ${monthYear(r.to)}`).join(', ')})`}
                </span>
              </span>
            </label>
          ) : (
            <p className="muted small">No years of experience found in the resume.</p>
          )}

          {fresh.length > 0 ? (
            <>
              <h3>Skills not in your profile yet</h3>
              <p className="muted small">Untick what you don't want. ★ adds it as a core skill (counts 3×).</p>
              <div className="skill-list">
                {fresh.map((s) => (
                  <span key={s.name} className={`chip chip-edit resume-skill ${picked[s.name] ? '' : 'is-off'} ${core[s.name] && picked[s.name] ? 'chip-core' : ''}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(picked[s.name])}
                      onChange={(e) => setPicked((p) => ({ ...p, [s.name]: e.target.checked }))}
                      aria-label={`Add ${s.name}`}
                    />
                    <button
                      type="button"
                      className="star"
                      title={core[s.name] ? 'Will be added as a core skill. Click to make secondary.' : 'Will be added as a secondary skill. Click to make core.'}
                      onClick={() => setCore((c) => ({ ...c, [s.name]: !c[s.name] }))}
                    >
                      <Icon name="star" size={12} />
                    </button>
                    {s.name}
                    <span className="muted resume-count" title={`Mentioned ${s.mentions} ${s.mentions === 1 ? 'time' : 'times'}`}>×{s.mentions}</span>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="muted small">Every skill found in the resume is already in your profile.</p>
          )}

          {known.length > 0 && (
            <p className="muted small">Already in your profile: {known.map((s) => s.name).join(', ')}.</p>
          )}

          <div className="resume-actions">
            <button type="button" className="btn btn-primary" disabled={nothing} onClick={apply}>
              {applyLabel || `Copy ${chosen.length > 0 ? `${chosen.length} ${chosen.length === 1 ? 'skill' : 'skills'}` : 'selected'} into the form`}
            </button>
            <button type="button" className="btn btn-ghost" onClick={discard}>Discard</button>
          </div>
        </div>
      )}
    </section>
  );
}
