// Defines __jhunterExtract(), which reads the job shown on the current page. Loading this file reads
// nothing: the function runs only when you click (the on-page button on LinkedIn, Naukri and Indeed,
// or the toolbar popup on any site).
//
// Order: the page's own schema.org JobPosting data (most job sites publish it for search engines),
// then known page elements of LinkedIn / Naukri / Indeed, then generic guesses. Site layouts change,
// so the popup always shows the result for you to correct before it is saved.
(() => {
  const text = (el) => (el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const first = (selectors, root = document) => {
    for (const s of selectors) {
      const el = root.querySelector(s);
      if (el && text(el)) return el;
    }
    return null;
  };
  const meta = (name) => document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.content?.trim() || '';

  // --- 1. schema.org JobPosting (JSON-LD) -----------------------------------------------------------
  function jsonLdJob() {
    const found = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const type = node['@type'];
      if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) found.push(node);
      if (node['@graph']) walk(node['@graph']);
    };
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        walk(JSON.parse(script.textContent));
      } catch {
        // not valid JSON: ignore this block
      }
    }
    const j = found[0];
    if (!j) return null;

    const places = [].concat(j.jobLocation || []).map((loc) => {
      const a = loc?.address || loc || {};
      if (typeof a === 'string') return a;
      const country = typeof a.addressCountry === 'object' ? a.addressCountry?.name : a.addressCountry;
      return [a.addressLocality, a.addressRegion, country].filter(Boolean).join(', ');
    });
    const required = [].concat(j.applicantLocationRequirements || []).map((r) => r?.name).filter(Boolean);
    const remote = /TELECOMMUTE/i.test(String(j.jobLocationType || ''));

    const pay = j.baseSalary?.value;
    let salaryText = '';
    if (pay && (pay.minValue || pay.maxValue || pay.value)) {
      const range = [pay.minValue ?? pay.value, pay.maxValue].filter(Boolean).join(' - ');
      salaryText = `${j.baseSalary.currency || ''} ${range}${pay.unitText ? ` per ${String(pay.unitText).toLowerCase()}` : ''}`.trim();
    }

    return {
      title: j.title || '',
      company: (typeof j.hiringOrganization === 'string' ? j.hiringOrganization : j.hiringOrganization?.name) || '',
      location: [...new Set([...places, ...required])].filter(Boolean).join(' / ') + (remote && !/remote/i.test(places.join(' ')) ? ' (Remote)' : ''),
      remote: remote ? true : null,
      descriptionHtml: typeof j.description === 'string' ? j.description : '',
      postedAt: j.datePosted || null,
      employmentType: [].concat(j.employmentType || []).join(', ').replace(/_/g, ' ').toLowerCase(),
      salaryText,
    };
  }

  // --- 2. known page elements -----------------------------------------------------------------------
  const SITES = [
    {
      host: /(^|\.)linkedin\.com$/,
      title: ['.job-details-jobs-unified-top-card__job-title', '.jobs-unified-top-card__job-title', '.top-card-layout__title', '.topcard__title'],
      company: ['.job-details-jobs-unified-top-card__company-name', '.jobs-unified-top-card__company-name', '.topcard__org-name-link', '.top-card-layout__card .topcard__flavor'],
      location: ['.job-details-jobs-unified-top-card__primary-description-container', '.jobs-unified-top-card__bullet', '.topcard__flavor--bullet'],
      description: ['#job-details', '.jobs-description__content', '.jobs-box__html-content', '.show-more-less-html__markup', '.description__text'],
    },
    {
      host: /(^|\.)naukri\.com$/,
      title: ['[class*="jd-header-title"]', 'h1'],
      company: ['[class*="jd-header-comp-name"] a', '[class*="jd-header-comp-name"]'],
      location: ['[class*="jhc__location"]', '[class*="jhc__loc"]'],
      description: ['[class*="JDC__dang-inner-html"]', '[class*="job-desc"]'],
      experience: ['[class*="jhc__exp"]'],
      salary: ['[class*="jhc__salary"]'],
    },
    {
      host: /(^|\.)indeed\.com$/,
      title: ['[data-testid="jobsearch-JobInfoHeader-title"]', '.jobsearch-JobInfoHeader-title', 'h2.jobsearch-JobInfoHeader-title'],
      company: ['[data-testid="inlineHeader-companyName"]', '[data-company-name="true"]', '.jobsearch-CompanyInfoContainer a'],
      location: ['[data-testid="inlineHeader-companyLocation"]', '[data-testid="job-location"]', '#jobLocationText'],
      description: ['#jobDescriptionText'],
      salary: ['#salaryInfoAndJobType', '[data-testid="jobsearch-OtherJobDetailsContainer"]'],
    },
  ];

  function siteJob() {
    const site = SITES.find((s) => s.host.test(location.hostname));
    if (!site) return {};
    const description = first(site.description);
    return {
      title: text(first(site.title)),
      company: text(first(site.company)),
      // LinkedIn's line reads "Pune, Maharashtra, India · 2 days ago · 40 applicants": keep the place.
      location: text(first(site.location)).split(' · ')[0],
      descriptionHtml: description ? description.innerHTML : '',
      experience: site.experience ? text(first(site.experience)) : '',
      salaryText: site.salary ? text(first(site.salary)) : '',
    };
  }

  // --- 3. generic guesses ---------------------------------------------------------------------------
  function genericJob() {
    const selection = String(window.getSelection?.() || '').trim();
    const main = first(['[class*="job-description" i]', '[id*="job-description" i]', '[class*="jobDescription" i]', '[class*="description" i]', 'main', 'article']);
    const ogTitle = meta('og:title') || document.title;
    return {
      title: text(first(['h1'])) || ogTitle.split(/ [|–—-] /)[0].trim(),
      company: meta('og:site_name'),
      location: '',
      // Text you selected on the page wins: select the description before clicking for the best result.
      descriptionText: selection.length > 80 ? selection : '',
      descriptionHtml: selection.length > 80 ? '' : main ? main.innerHTML : '',
    };
  }

  const pick = (...values) => values.find((v) => typeof v === 'string' && v.trim()) || '';

  globalThis.__jhunterExtract = function extract() {
    const ld = jsonLdJob() || {};
    const site = siteJob();
    const generic = genericJob();

    let descriptionHtml = pick(site.descriptionHtml, ld.descriptionHtml, generic.descriptionHtml).slice(0, 150000);
    const descriptionText = descriptionHtml ? '' : (generic.descriptionText || '').slice(0, 80000);
    // Naukri shows the experience range ("2 - 5 years") outside the description; J-Hunter scores on it.
    if (site.experience && /\d/.test(site.experience)) descriptionHtml = `<p>Experience: ${site.experience.replace(/[<>]/g, '')}</p>${descriptionHtml}`;

    const place = pick(site.location, ld.location, generic.location).slice(0, 300);
    const title = pick(site.title, ld.title, generic.title).slice(0, 300);
    const remoteText = /\b(remote|work from home|wfh)\b/i.test(`${place} ${title}`);
    return {
      title,
      company: pick(site.company, ld.company, generic.company).slice(0, 200),
      location: place,
      remote: ld.remote === true || remoteText ? true : null,
      descriptionHtml,
      descriptionText,
      salaryText: pick(site.salaryText, ld.salaryText).slice(0, 200),
      employmentType: (ld.employmentType || '').slice(0, 80),
      postedAt: ld.postedAt || null,
      url: location.href,
      // How it was read, shown in the popup so you know how much to check.
      readFrom: site.title ? 'page' : ld.title ? 'job data' : 'guess',
    };
  };

})();
