// The toolbar popup: reads the job on the current tab, lets you correct it, and saves it.
// Works on any job page; on LinkedIn, Naukri and Indeed there is also a button on the page itself.

const DEFAULT_API = 'http://localhost:5000/api';
const DEFAULT_APP = 'http://localhost:5173';
const $ = (id) => document.getElementById(id);

let job = null;

function status(message, tone = '') {
  $('status').textContent = message;
  $('status').className = `status ${tone}`;
  $('status').hidden = !message;
}

async function readPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url || '')) {
    status('Open a job posting in this tab, then click the button again.', 'bad');
    return;
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] });
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => globalThis.__jhunterExtract() });
    job = result || { url: tab.url };
  } catch {
    // Pages the browser protects (its web store, PDF viewer…): fill in by hand.
    job = { url: tab.url, title: (tab.title || '').split(/ [|–—-] /)[0], readFrom: 'guess' };
  }
  $('title').value = job.title || '';
  $('company').value = job.company || '';
  $('location').value = job.location || '';
  $('remote').checked = job.remote === true;
  const chars = (job.descriptionHtml || job.descriptionText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
  $('description-note').textContent = chars
    ? `Description found (${chars.toLocaleString()} characters). It is used for the match score.`
    : 'No description found. Select the description text on the page and reopen this popup to include it; without it the score comes from the title alone.';
  status(
    job.readFrom === 'guess' ? "This isn't a site J-Hunter knows, so check the details below." : 'Check the details, then save.',
    job.readFrom === 'guess' ? 'bad' : '',
  );
  $('job').hidden = false;
}

async function save(track) {
  const payload = {
    ...job,
    title: $('title').value.trim(),
    company: $('company').value.trim(),
    location: $('location').value.trim(),
    remote: $('remote').checked ? true : null,
    track,
  };
  delete payload.readFrom;
  if (!payload.title) {
    status('The job title is needed.', 'bad');
    return;
  }
  $('save').disabled = true;
  $('applied').disabled = true;
  status('Saving…');
  const res = await chrome.runtime.sendMessage({ type: 'jhunter:save', job: payload });
  $('save').disabled = false;
  $('applied').disabled = false;
  if (!res?.ok) {
    status(res?.error || 'Saving failed.', 'bad');
    return;
  }
  const saved = res.data.job;
  $('job').hidden = true;
  status('');
  $('done').hidden = false;
  $('done-text').textContent = saved
    ? `${res.data.created ? 'Saved' : 'Already in J-Hunter, updated'}: ${saved.title} at ${saved.company}. Match ${saved.score}/100.${res.data.application ? ` In your tracker as ${res.data.application.status}.` : ''}`
    : res.data.note;
  $('done-link').href = saved ? `${res.appUrl}/?market=${saved.market}&job=${saved.id}` : `${res.appUrl}/tracker`;
}

$('job').addEventListener('submit', (e) => {
  e.preventDefault();
  save($('track').checked ? 'saved' : null);
});
$('applied').addEventListener('click', () => save('applied'));

// --- settings ---------------------------------------------------------------------------------------
$('toggle-settings').addEventListener('click', async () => {
  const opening = $('settings').hidden;
  if (opening) {
    const { apiUrl, appUrl } = await chrome.storage.sync.get({ apiUrl: DEFAULT_API, appUrl: DEFAULT_APP });
    $('api-url').value = apiUrl;
    $('app-url').value = appUrl;
  }
  $('settings').hidden = !opening;
});
$('settings').addEventListener('submit', async (e) => {
  e.preventDefault();
  const clean = (value, fallback) => (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(value.trim()) ? value.trim().replace(/\/+$/, '') : fallback);
  const apiUrl = clean($('api-url').value, DEFAULT_API);
  const appUrl = clean($('app-url').value, DEFAULT_APP);
  await chrome.storage.sync.set({ apiUrl, appUrl });
  $('api-url').value = apiUrl;
  $('app-url').value = appUrl;
  $('settings').hidden = true;
  status('Settings saved.', 'good');
});

readPage();
