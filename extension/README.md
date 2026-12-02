# Save to J-Hunter (browser extension)

Saves the job you are looking at to your local J-Hunter: it gets a match score like any other job and, if you want, a
tracker card. Works in Chrome and Edge. It only acts when you click, one job at a time, so it stays within what you
would copy and paste by hand.

## Install (once)

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Switch on **Developer mode**.
3. Click **Load unpacked** and choose this `extension` folder.
4. Pin **Save to J-Hunter** to the toolbar (the puzzle-piece menu).

The J-Hunter backend must be running (`start-all.cmd`), because the extension sends the job to it.

## Use

- **On LinkedIn, Naukri, Indeed, foundit, Hirist, Instahyre, Cutshort and Wellfound job pages** a **Save to J-Hunter**
  button appears at the bottom right. (foundit and Hirist are the way to get their jobs into J-Hunter: the backend
  can't read those two sites.) One click saves
  the job and adds it to your tracker as *Saved*. The note that follows shows the match score and a link to the job in
  J-Hunter.
- **On any page** click the toolbar button. The popup shows what it read (title, company, location, remote or not) so
  you can correct it, then **Save** or **Save as applied**. Untick *Also add to my tracker* to keep it out of the tracker.
- On a site J-Hunter doesn't know, select the description text on the page before opening the popup, and that text is
  used for the score.

A job saved twice, or one that a source also fetched, stays a single card with both links. An on-site job outside India
has no bucket on the Jobs page, so it is saved to the tracker only.

## Settings

Click **Settings** in the popup if J-Hunter runs on other ports. Defaults: API `http://localhost:5000/api`, app
`http://localhost:5173`. Only addresses on this computer are accepted.

## What it can access

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the page in the current tab when you click the toolbar button |
| Job pages of LinkedIn, Naukri, Indeed, foundit, Hirist, Instahyre, Cutshort and Wellfound | Show the on-page button there |
| `http://localhost`, `http://127.0.0.1` | Send the job to your J-Hunter backend |
| `storage` | Remember the two addresses in Settings |

Nothing is read until you click, and nothing is sent anywhere except your own J-Hunter.

## How it reads a job

`extract.js` tries, in order: the page's own schema.org `JobPosting` data (most job sites publish it for search
engines), known page elements on LinkedIn, Naukri and Indeed, then general guesses (the main heading, the site name).
The three sites change their pages now and then. When a field comes out wrong or empty, correct it in the popup, and
update the selector lists at the top of `extract.js` (`SITES`).

## Files

| File | What it does |
|---|---|
| `manifest.json` | Extension definition (Manifest V3) |
| `extract.js` | Reads the job from the page |
| `content.js`, `content.css` | The on-page button on LinkedIn, Naukri and Indeed |
| `popup.html`, `popup.js`, `popup.css` | The toolbar popup and its settings |
| `background.js` | Sends the job to `POST /api/jobs/import` |

After editing a file, press the reload icon on the extension's card in `chrome://extensions`, then reload the job page.
