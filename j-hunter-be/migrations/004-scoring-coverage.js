// Scoring now measures how much of a job's stack you cover (score_details gains coverage,
// missingStack and titleOnly). No schema change: this only asks for one re-score at start-up, so
// existing jobs get the new scores without waiting for the next refresh.
export const rescore = true;

export async function up() {}
