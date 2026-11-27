/**
 * Companies whose public careers boards J-Hunter reads directly (Greenhouse / Lever / Ashby).
 * These are the main source of India *work-from-office* jobs that need no API key.
 *
 * Every slug below was checked on 2026-11-26 and had open roles located in India.
 * Add your own: open the company's careers page — if the URL looks like
 *   boards.greenhouse.io/<slug>  or job-boards.greenhouse.io/<slug>  → greenhouse
 *   jobs.lever.co/<slug>                                              → lever
 *   jobs.ashbyhq.com/<slug>                                           → ashby
 * then add { slug, name } to the matching list and restart the server.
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
};
