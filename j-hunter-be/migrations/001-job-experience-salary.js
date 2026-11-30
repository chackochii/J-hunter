// Jobs: the experience range (years) parsed from each posting and its salary converted to INR lakhs
// per year, stored as columns so the job list can filter on them. Filled by the re-score.
export const rescore = true;

export async function up({ ifTable }) {
  await ifTable(
    'jobs',
    `ALTER TABLE jobs
       ADD COLUMN IF NOT EXISTS exp_min INTEGER,
       ADD COLUMN IF NOT EXISTS exp_max INTEGER,
       ADD COLUMN IF NOT EXISTS salary_min_lpa DOUBLE PRECISION,
       ADD COLUMN IF NOT EXISTS salary_max_lpa DOUBLE PRECISION`,
  );
}
