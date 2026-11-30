// "Not interested because…": why a job was hidden, and two profile lists that hide matching jobs
// automatically (companies you don't want, and words you never want in a job title).
export async function up({ ifTable }) {
  await ifTable(
    'jobs',
    `ALTER TABLE jobs
       ADD COLUMN IF NOT EXISTS hidden_reason VARCHAR(20),
       ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ`,
  );
  await ifTable(
    'profile',
    `ALTER TABLE profile
       ADD COLUMN IF NOT EXISTS blocked_companies JSONB NOT NULL DEFAULT '[]'::jsonb,
       ADD COLUMN IF NOT EXISTS hidden_title_words JSONB NOT NULL DEFAULT '[]'::jsonb`,
  );
}
