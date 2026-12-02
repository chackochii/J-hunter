import { useRef, useState } from 'react';
import Icon from '@/components/Icon';
import { useToast } from '@/hooks/useToast';

const ACCEPT = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';
const OK_NAME = /\.(pdf|docx|txt)$/i;

/**
 * "Match jobs to your CV" on the Jobs page: drop a CV on the box, click it, or paste a copied file.
 * `onFile(file)` gets the file; the Jobs page reads it (ResumeImport) and updates the profile.
 */
export default function CvMatchCard({ onFile }) {
  const { toast } = useToast();
  const input = useRef(null);
  const [over, setOver] = useState(false);

  const take = (file) => {
    if (!file) return;
    if (!OK_NAME.test(file.name || '')) {
      toast('Use a PDF, DOCX or text file.', { tone: 'bad' });
      return;
    }
    onFile(file);
  };
  const choose = () => input.current?.click();

  return (
    <section className="card cv-card">
      <h2>Match jobs to your CV</h2>
      <p className="muted small">Upload your CV: J-Hunter adds its skills and years to your profile and re-scores every job.</p>
      <div
        className={`dropzone ${over ? 'over' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Choose your CV"
        onClick={choose}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choose())}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files?.[0]);
        }}
        onPaste={(e) => {
          const file = e.clipboardData?.files?.[0];
          if (file) {
            e.preventDefault();
            take(file);
          }
        }}
      >
        <span className="dropzone-icon"><Icon name="file" size={20} /></span>
        <span className="small muted">Drop your CV here, click to choose, or paste it. PDF or DOCX, read and not stored.</span>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept={ACCEPT}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          take(file);
        }}
      />
      <button type="button" className="btn btn-primary cv-btn" onClick={choose}>
        <Icon name="upload" size={16} /> Get matched
      </button>
    </section>
  );
}
