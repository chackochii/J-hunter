// Sends a job to the J-Hunter backend. Requests go from here (the extension), not from the job site's
// page, so the page can't see them and the site's own rules for web requests don't block them.

const DEFAULT_API = 'http://localhost:5000/api';
const DEFAULT_APP = 'http://localhost:5173';

async function settings() {
  const { apiUrl, appUrl } = await chrome.storage.sync.get({ apiUrl: DEFAULT_API, appUrl: DEFAULT_APP });
  return { apiUrl: String(apiUrl).replace(/\/+$/, ''), appUrl: String(appUrl).replace(/\/+$/, '') };
}

/** POST /api/jobs/import. Resolves to { ok, data?, error?, appUrl }. Never rejects. */
async function saveJob(job) {
  const { apiUrl, appUrl } = await settings();
  try {
    const res = await fetch(`${apiUrl}/jobs/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(job),
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) return { ok: false, error: body?.message || `J-Hunter answered ${res.status}`, appUrl };
    return { ok: true, data: body.data, appUrl };
  } catch {
    return { ok: false, error: `Can't reach J-Hunter at ${apiUrl}. Is the backend running (start-all.cmd)?`, appUrl };
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'jhunter:save') return false;
  saveJob(message.job).then(sendResponse);
  return true; // the answer comes later
});
