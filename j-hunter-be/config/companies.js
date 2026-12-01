/**
 * The built-in companies whose public careers boards J-Hunter reads directly. These are the main
 * source of India *work-from-office* jobs that need no API key.
 *
 * This list only seeds the `companies` table at start-up. Add, switch off or remove companies on the
 * Sources page ("Company careers boards"): paste the company's careers-page URL and J-Hunter works out
 * the rest. A built-in company can be switched off there but not removed.
 *
 * Greenhouse, Lever and Ashby slugs were checked on 2026-11-26, the others on 2026-12-01; all had open
 * roles located in India.
 *   boards.greenhouse.io/<slug>  or job-boards.greenhouse.io/<slug>  → greenhouse
 *   jobs.lever.co/<slug>                                              → lever
 *   jobs.ashbyhq.com/<slug>                                           → ashby
 *   jobs.smartrecruiters.com/<slug>                                   → smartrecruiters
 *   <slug>.recruitee.com                                              → recruitee
 *   <tenant>.wdN.myworkdayjobs.com/<site>                             → workday, slug "<tenant>.wdN/<site>"
 */
export const COMPANY_BOARDS = {
  greenhouse: [
    { slug: 'okta', name: 'Okta' },
    { slug: 'zscaler', name: 'Zscaler' },
    { slug: 'mongodb', name: 'MongoDB' },
    { slug: 'databricks', name: 'Databricks' },
    { slug: 'stripe', name: 'Stripe' },
    { slug: 'rubrik', name: 'Rubrik' },
    { slug: 'gitlab', name: 'GitLab' },
    { slug: 'zetaglobal', name: 'Zeta Global' },
    { slug: 'inmobi', name: 'InMobi' },
    { slug: 'hackerrank', name: 'HackerRank' },
    { slug: 'elastic', name: 'Elastic' },
    { slug: 'twilio', name: 'Twilio' },
    { slug: 'druva', name: 'Druva' },
    { slug: 'coinbase', name: 'Coinbase' },
    { slug: 'sumologic', name: 'Sumo Logic' },
    { slug: 'datadog', name: 'Datadog' },
    { slug: 'groww', name: 'Groww' },
    { slug: 'observeai', name: 'Observe.AI' },
    { slug: 'newrelic', name: 'New Relic' },
    { slug: 'yugabyte', name: 'Yugabyte' },
    { slug: 'figma', name: 'Figma' },
    { slug: 'grafanalabs', name: 'Grafana Labs' },
  ],
  lever: [
    { slug: 'paytm', name: 'Paytm' },
    { slug: 'meesho', name: 'Meesho' },
    { slug: 'zeta', name: 'Zeta' },
    { slug: 'mindtickle', name: 'Mindtickle' },
    { slug: 'fampay', name: 'FamPay' },
    { slug: 'cred', name: 'CRED' },
    { slug: 'outreach', name: 'Outreach' },
    { slug: 'pocketfm', name: 'Pocket FM' },
  ],
  ashby: [
    { slug: 'sarvam', name: 'Sarvam AI' },
    { slug: 'plane', name: 'Plane' },
    { slug: 'signoz', name: 'SigNoz' },
    { slug: 'atlan', name: 'Atlan' },
    { slug: 'composio', name: 'Composio' },
    { slug: 'ashby', name: 'Ashby' },
    { slug: 'openai', name: 'OpenAI' },
    { slug: 'perplexity', name: 'Perplexity' },
    { slug: 'cursor', name: 'Cursor' },
    { slug: 'temporal', name: 'Temporal' },
    { slug: 'notion', name: 'Notion' },
    { slug: 'clerk', name: 'Clerk' },
  ],
  smartrecruiters: [
    { slug: 'Freshworks', name: 'Freshworks' },
    { slug: 'ServiceNow', name: 'ServiceNow' },
    { slug: 'Experian', name: 'Experian' },
    { slug: 'NielsenIQ', name: 'NielsenIQ' },
    { slug: 'Wise', name: 'Wise' },
    { slug: 'BoschGroup', name: 'Bosch' },
  ],
  recruitee: [{ slug: 'atlys', name: 'Atlys' }],
  workday: [
    { slug: 'nvidia.wd5/NVIDIAExternalCareerSite', name: 'NVIDIA' },
    { slug: 'salesforce.wd12/External_Career_Site', name: 'Salesforce' },
    { slug: 'adobe.wd5/external_experienced', name: 'Adobe' },
    { slug: 'paypal.wd1/jobs', name: 'PayPal' },
    { slug: 'intel.wd1/External', name: 'Intel' },
  ],
};
