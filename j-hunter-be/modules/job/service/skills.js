/**
 * The skill catalogue: known spellings of common technologies.
 *
 * Used three ways:
 *   - scoring.js matches your profile's skills against a job with these spellings;
 *   - scoring.js also looks for the catalogue's *other* technologies in the job (its "stack"), to work
 *     out how much of what the job asks for you cover;
 *   - resumeService.js finds skills in an uploaded resume.
 *
 * Entry fields:
 *   label     how the skill is shown
 *   strong    spellings that always count
 *   weak      spellings that only count when a skill starting with `weakIf` also matched
 *             ("express" alone is too common a word; next to Node.js it means Express.js)
 *   exclude   phrases removed from the text before matching ("React" must not match "React Native")
 *   aka       other names you might type for this skill on the Profile page
 *   stack     weight as part of a job's required stack: 1 = language or framework,
 *             0.5 = database, cloud or tool, absent = too general to count (Git, REST, HTML/CSS…)
 *   impliedBy not counted as missing when you have one of these (PostgreSQL when you list SQL)
 */
export const CATALOG = {
  // --- JavaScript / TypeScript ---
  // "js" alone means JavaScript, but not as the end of "Node.js" or "React JS".
  javascript: {
    label: 'JavaScript',
    strong: ['javascript', 'es6', 'ecmascript', 'js'],
    exclude: ['node.js', 'node js', 'react.js', 'react js', 'next.js', 'next js', 'vue.js', 'express.js', 'express js', 'nest.js', 'angular.js', 'nuxt.js', 'three.js', 'd3.js'],
    stack: 1,
  },
  typescript: { label: 'TypeScript', strong: ['typescript'], aka: ['ts'], stack: 0.5 },
  react: { label: 'React', strong: ['react', 'react.js', 'reactjs', 'react js'], exclude: ['react native'], aka: ['react.js', 'reactjs'], stack: 1 },
  'react native': { label: 'React Native', strong: ['react native'], stack: 1 },
  'node.js': { label: 'Node.js', strong: ['node.js', 'nodejs', 'node js', 'node'], aka: ['node', 'nodejs'], stack: 1 },
  express: { label: 'Express', strong: ['express.js', 'expressjs', 'express js'], weak: ['express'], weakIf: 'node', aka: ['express.js', 'expressjs'], stack: 0.5 },
  'next.js': { label: 'Next.js', strong: ['next.js', 'nextjs', 'next js'], aka: ['nextjs', 'next'], stack: 0.5 },
  nestjs: { label: 'NestJS', strong: ['nestjs', 'nest.js'], aka: ['nest.js', 'nest'], stack: 0.5 },
  redux: { label: 'Redux', strong: ['redux', 'redux toolkit', 'rtk'] },
  angular: { label: 'Angular', strong: ['angular', 'angularjs', 'angular.js'], stack: 1 },
  vue: { label: 'Vue', strong: ['vue', 'vue.js', 'vuejs', 'nuxt', 'nuxt.js'], aka: ['vue.js', 'vuejs'], stack: 1 },
  svelte: { label: 'Svelte', strong: ['svelte', 'sveltekit'], stack: 1 },
  mern: { label: 'MERN', strong: ['mern'] },
  graphql: { label: 'GraphQL', strong: ['graphql'], stack: 0.5 },
  tailwind: { label: 'Tailwind', strong: ['tailwind', 'tailwindcss', 'tailwind css'], aka: ['tailwindcss', 'tailwind css'] },
  'html/css': { label: 'HTML/CSS', strong: ['html', 'html5', 'css', 'css3', 'scss', 'sass'], aka: ['html', 'css'] },

  // --- Python ---
  python: { label: 'Python', strong: ['python', 'python3'], stack: 1 },
  fastapi: { label: 'FastAPI', strong: ['fastapi', 'fast api'], stack: 0.5 },
  django: { label: 'Django', strong: ['django'], stack: 1 },
  flask: { label: 'Flask', strong: ['flask'], stack: 0.5 },

  // --- Other languages and their frameworks ---
  java: { label: 'Java', strong: ['java', 'j2ee', 'jvm'], stack: 1 },
  spring: { label: 'Spring Boot', strong: ['spring boot', 'springboot', 'spring framework', 'spring mvc', 'spring cloud'], aka: ['spring boot', 'springboot'], stack: 1 },
  kotlin: { label: 'Kotlin', strong: ['kotlin'], stack: 1 },
  scala: { label: 'Scala', strong: ['scala'], stack: 1 },
  'c#': { label: 'C#', strong: ['c#', 'csharp', 'c sharp'], aka: ['csharp'], stack: 1 },
  '.net': { label: '.NET', strong: ['.net', 'dotnet', 'asp.net', '.net core', 'dot net'], aka: ['dotnet', 'asp.net'], stack: 1 },
  'c++': { label: 'C++', strong: ['c++', 'cpp'], aka: ['cpp'], stack: 1 },
  golang: { label: 'Go', strong: ['golang', 'go lang'], aka: ['go'], stack: 1 },
  rust: { label: 'Rust', strong: ['rust'], stack: 1 },
  php: { label: 'PHP', strong: ['php'], stack: 1 },
  laravel: { label: 'Laravel', strong: ['laravel', 'symfony', 'codeigniter'], stack: 1 },
  ruby: { label: 'Ruby', strong: ['ruby', 'ruby on rails', 'rails', 'ror'], aka: ['rails', 'ruby on rails'], stack: 1 },
  elixir: { label: 'Elixir', strong: ['elixir', 'phoenix framework'], stack: 1 },
  swift: { label: 'Swift', strong: ['swift', 'swiftui', 'objective-c', 'objective c'], stack: 1 },
  android: { label: 'Android', strong: ['android'], stack: 1 },
  ios: { label: 'iOS', strong: ['ios'], stack: 1 },
  flutter: { label: 'Flutter', strong: ['flutter', 'dart'], stack: 1 },

  // --- Platforms that are a job in themselves ---
  salesforce: { label: 'Salesforce', strong: ['salesforce', 'apex', 'sfdc'], stack: 1 },
  sap: { label: 'SAP', strong: ['sap', 'abap'], stack: 1 },
  servicenow: { label: 'ServiceNow', strong: ['servicenow'], stack: 1 },
  wordpress: { label: 'WordPress', strong: ['wordpress', 'woocommerce'], stack: 1 },
  shopify: { label: 'Shopify', strong: ['shopify'], stack: 1 },
  magento: { label: 'Magento', strong: ['magento'], stack: 1 },
  drupal: { label: 'Drupal', strong: ['drupal'], stack: 1 },
  unity: { label: 'Unity', strong: ['unity3d', 'unity engine', 'unreal engine'], stack: 1 },
  blockchain: { label: 'Blockchain', strong: ['solidity', 'blockchain', 'web3', 'smart contracts'], aka: ['solidity', 'web3'], stack: 1 },

  // --- Data stores ---
  mongodb: { label: 'MongoDB', strong: ['mongodb', 'mongo db', 'mongoose', 'mongo'], aka: ['mongo'], stack: 0.5 },
  postgresql: { label: 'PostgreSQL', strong: ['postgresql', 'postgres', 'psql'], aka: ['postgres'], stack: 0.5, impliedBy: ['sql'] },
  sql: { label: 'SQL', strong: ['sql', 'mysql', 'postgresql', 'postgres'], aka: ['mysql'], stack: 0.5, impliedBy: ['postgresql'] },
  redis: { label: 'Redis', strong: ['redis'], stack: 0.5 },
  elasticsearch: { label: 'Elasticsearch', strong: ['elasticsearch', 'elastic search', 'opensearch'], stack: 0.5 },
  dynamodb: { label: 'DynamoDB', strong: ['dynamodb', 'cassandra'], stack: 0.5 },
  kafka: { label: 'Kafka', strong: ['kafka', 'rabbitmq'], aka: ['rabbitmq'], stack: 0.5 },
  spark: { label: 'Spark', strong: ['apache spark', 'pyspark', 'hadoop', 'databricks', 'snowflake'], aka: ['pyspark'], stack: 0.5 },

  // --- Cloud and tooling ---
  aws: { label: 'AWS', strong: ['aws', 'amazon web services', 'lambda', 'ec2', 's3'], stack: 0.5 },
  azure: { label: 'Azure', strong: ['azure'], stack: 0.5 },
  gcp: { label: 'GCP', strong: ['gcp', 'google cloud'], aka: ['google cloud'], stack: 0.5 },
  docker: { label: 'Docker', strong: ['docker', 'containers', 'containerization'], stack: 0.5 },
  kubernetes: { label: 'Kubernetes', strong: ['kubernetes', 'k8s'], aka: ['k8s'], stack: 0.5 },
  terraform: { label: 'Terraform', strong: ['terraform', 'ansible'], stack: 0.5 },
  'machine learning': { label: 'Machine Learning', strong: ['machine learning', 'pytorch', 'tensorflow', 'deep learning'], aka: ['ml', 'pytorch', 'tensorflow'], stack: 0.5 },
  selenium: { label: 'Test automation', strong: ['selenium', 'cypress', 'playwright', 'appium'], aka: ['cypress', 'playwright'], stack: 0.5 },

  // --- Too general to be "the stack" ---
  'rest api': { label: 'REST API', strong: ['rest api', 'rest apis', 'restful', 'rest-ful', 'rest services', 'rest endpoints'], aka: ['rest', 'restful'] },
  git: { label: 'Git', strong: ['git', 'github', 'gitlab'] },
  microservices: { label: 'Microservices', strong: ['microservices', 'micro-services', 'microservice'] },
  'ci/cd': { label: 'CI/CD', strong: ['ci/cd', 'cicd', 'jenkins', 'github actions'], aka: ['jenkins'] },
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const body = (phrase) => esc(String(phrase).trim().toLowerCase()).replace(/\s+/g, '[\\s-]?');

/** A whole word or phrase, case-insensitive: "java" doesn't match "javascript", "c" doesn't match "c++". */
export const wordRx = (phrase) => new RegExp(`(?<![a-z0-9+#])${body(phrase)}(?![a-z0-9+#])`, 'i');
export const canon = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

// "node" → "node.js", "reactjs" → "react": every catalogue id and `aka` name.
const ID_BY_NAME = {};
for (const [id, def] of Object.entries(CATALOG)) {
  ID_BY_NAME[id] = id;
  ID_BY_NAME[canon(def.label)] ??= id;
  for (const name of def.aka || []) ID_BY_NAME[canon(name)] ??= id;
}

/** The catalogue id for a skill name as typed, or null when the catalogue doesn't know it. */
export const catalogId = (name) => ID_BY_NAME[canon(name)] || null;

function compile(id, def) {
  const exclude = def.exclude?.length ? new RegExp(`(?<![a-z0-9+#])(?:${def.exclude.map(body).join('|')})(?![a-z0-9+#])`, 'gi') : null;
  const strong = def.strong.map(wordRx);
  const weak = (def.weak || []).map(wordRx);
  const clean = (text) => (exclude ? text.replace(exclude, ' ') : text);
  return {
    id,
    label: def.label,
    stack: def.stack || 0,
    impliedBy: def.impliedBy || [],
    weakIf: def.weakIf || null,
    hasWeak: weak.length > 0,
    clean,
    in: (text) => strong.some((rx) => rx.test(clean(text))),
    weakIn: (text) => weak.some((rx) => rx.test(clean(text))),
  };
}

/** Every catalogue entry, ready to match. */
export const COMPILED = Object.entries(CATALOG).map(([id, def]) => compile(id, def));
const COMPILED_BY_ID = Object.fromEntries(COMPILED.map((c) => [c.id, c]));

/** Matcher for one of your profile's skills ({ name, core }). Unknown names are matched literally. */
export function compileSkill(skill) {
  const id = catalogId(skill.name);
  const base = id ? COMPILED_BY_ID[id] : compile(canon(skill.name), { label: skill.name, strong: [canon(skill.name)] });
  return { ...base, name: skill.name, core: Boolean(skill.core), key: base.id };
}

/** Catalogue skills mentioned in free text (a resume): [{ id, label, count }], most mentioned first. */
export function findSkills(text = '') {
  const found = [];
  const ids = new Set();
  for (const c of COMPILED) {
    if (c.in(text)) {
      ids.add(c.id);
      found.push(c);
    }
  }
  for (const c of COMPILED) {
    if (!ids.has(c.id) && c.hasWeak && [...ids].some((id) => id.startsWith(c.weakIf)) && c.weakIn(text)) found.push(c);
  }
  const count = (c) => {
    const def = CATALOG[c.id];
    const rx = new RegExp(`(?<![a-z0-9+#])(?:${[...def.strong, ...(def.weak || [])].map(body).join('|')})(?![a-z0-9+#])`, 'gi');
    return (c.clean(text).match(rx) || []).length;
  };
  return found.map((c) => ({ id: c.id, label: c.label, count: count(c) })).sort((a, b) => b.count - a.count);
}
