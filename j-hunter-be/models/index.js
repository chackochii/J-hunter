// Central model registry — imports every module's model and wires associations.
import { DataTypes } from 'sequelize';
import { sequelize } from '../config/db.js';

import defineJob from '../modules/job/model/job.js';
import defineApplication from '../modules/application/model/application.js';
import defineProfile from '../modules/profile/model/profile.js';
import defineSourceState from '../modules/source/model/sourceState.js';
import defineFetchRun from '../modules/refresh/model/fetchRun.js';

const db = { sequelize };

// Jobs and the application tracker
db.Job = defineJob(sequelize, DataTypes);
db.Application = defineApplication(sequelize, DataTypes);

// The single-row profile used for scoring and alerts
db.Profile = defineProfile(sequelize, DataTypes);

// Source status and refresh history (Sources page, header progress)
db.SourceState = defineSourceState(sequelize, DataTypes);
db.FetchRun = defineFetchRun(sequelize, DataTypes);

for (const model of Object.values(db)) model.associate?.(db);

export default db;
