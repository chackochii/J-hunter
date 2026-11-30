// The three job buckets, tracker statuses and work modes. Keys must match
// j-hunter-be (modules/job/model/job.js and modules/application/model/application.js).

export const MARKETS = [
  {
    key: 'remote_india',
    label: 'Remote · India',
    short: 'Remote IN',
    hint: 'Remote roles based in India or open to candidates living in India',
  },
  {
    key: 'remote_global',
    label: 'Remote · Outside India',
    short: 'Remote Intl',
    hint: 'Remote roles at international companies and boards',
  },
  {
    key: 'india_office',
    label: 'India · Work from office',
    short: 'Office IN',
    hint: 'On-site and hybrid roles in Indian cities',
  },
];
export const MARKET_LABEL = Object.fromEntries(MARKETS.map((m) => [m.key, m.label]));

export const STATUSES = [
  { key: 'saved', label: 'Saved' },
  { key: 'applied', label: 'Applied' },
  { key: 'interview', label: 'Interview' },
  { key: 'offer', label: 'Offer' },
  { key: 'rejected', label: 'Rejected' },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.key, s.label]));

export const WORK_MODE_LABEL = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

// "Not interested because…" when hiding a job. Keys must match HIDE_REASONS in j-hunter-be
// (modules/job/model/job.js). 'rule' = hidden automatically by your profile's hide lists.
export const HIDE_REASONS = [
  { key: 'too_senior', label: 'Too senior' },
  { key: 'wrong_stack', label: 'Wrong tech stack' },
  { key: 'location', label: 'Location' },
  { key: 'company', label: 'Company' },
  { key: 'other', label: 'Something else' },
];
export const HIDE_REASON_LABEL = {
  ...Object.fromEntries(HIDE_REASONS.map((r) => [r.key, r.label])),
  rule: 'Your hide lists',
};

// Main stacks other than yours, offered as "also hide every job with … in the title".
export const OTHER_STACKS = [
  'React Native', 'ASP.NET', '.NET', 'C#', 'Java', 'Spring Boot', 'PHP', 'Laravel', 'Angular', 'Vue', 'Flutter',
  'Android', 'iOS', 'Swift', 'Kotlin', 'Golang', 'Ruby', 'Rails', 'Salesforce', 'SAP', 'WordPress', 'Magento',
  'Shopify', 'Drupal', 'C++', 'Rust', 'Scala', 'Unity', 'Dynamics 365', 'ServiceNow', 'Mainframe', 'COBOL',
];
