// The "Save to J-Hunter" button on job pages of LinkedIn, Naukri, Indeed, foundit, Hirist, Instahyre, Cutshort
// and Wellfound (manifest.json lists the pages). One click saves the job you
// are looking at (and adds it to your tracker as Saved). Nothing is read or sent until you click.
(() => {
  if (document.getElementById('jhunter-save')) return;

  const box = document.createElement('div');
  box.id = 'jhunter-save';
  box.innerHTML = '<button type="button" class="jhunter-btn">Save to J-Hunter</button><div class="jhunter-note" role="status" hidden></div>';
  const button = box.querySelector('button');
  const note = box.querySelector('.jhunter-note');

  /** Is a single job open? (Search pages with a job in the side panel count.) */
  const onJobPage = () => {
    const { hostname, pathname, search } = window.location;
    if (/linkedin\.com$/.test(hostname)) return /\/jobs\/view\//.test(pathname) || /[?&]currentJobId=\d+/.test(search);
    if (/indeed\.com$/.test(hostname)) return /\/viewjob/.test(pathname) || /[?&]vjk=/.test(search);
    return true; // the other sites: the script only runs on their job pages
  };

  const show = (message, tone, link) => {
    note.hidden = false;
    note.className = `jhunter-note jhunter-${tone}`;
    note.textContent = message;
    if (link) {
      const a = document.createElement('a');
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = ' Open';
      note.append(a);
    }
    clearTimeout(show.timer);
    show.timer = setTimeout(() => (note.hidden = true), 9000);
  };

  button.addEventListener('click', async () => {
    const job = globalThis.__jhunterExtract?.();
    if (!job?.title) {
      show("Couldn't read this job. Use the J-Hunter toolbar button to fill it in by hand.", 'bad');
      return;
    }
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const res = await chrome.runtime.sendMessage({ type: 'jhunter:save', job: { ...job, track: 'saved' } });
      if (!res?.ok) {
        show(res?.error || 'Saving failed.', 'bad');
      } else if (res.data.job) {
        show(`Saved: ${res.data.job.title} · match ${res.data.job.score}.`, 'good', `${res.appUrl}/?market=${res.data.job.market}&job=${res.data.job.id}`);
      } else {
        show(res.data.note || 'Saved to the tracker.', 'good', `${res.appUrl}/tracker`);
      }
    } catch {
      // The extension was reloaded or updated while this page stayed open.
      show('Reload this page and try again.', 'bad');
    } finally {
      button.disabled = false;
      button.textContent = 'Save to J-Hunter';
    }
  });

  // These sites change the job without loading a new page, so check the address now and then.
  const sync = () => {
    box.hidden = !onJobPage();
  };
  document.body.append(box);
  sync();
  setInterval(sync, 1500);
})();
