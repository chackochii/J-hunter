// Tracker: when to remind you to follow up on an application. Cards already marked "applied"
// get a reminder FOLLOW_UP_DAYS after the date they were applied.
import { config } from '../config/env.js';

export async function up({ ifTable }) {
  const days = Number(config.reminders.followUpDays);
  await ifTable(
    'applications',
    'ALTER TABLE applications ADD COLUMN IF NOT EXISTS follow_up_at TIMESTAMPTZ',
    `UPDATE applications
        SET follow_up_at = applied_at + interval '${days} days'
      WHERE status = 'applied' AND applied_at IS NOT NULL AND follow_up_at IS NULL`,
  );
}
