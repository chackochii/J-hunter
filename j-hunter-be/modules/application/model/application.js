export const APPLICATION_STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'];

/** Application tracker card. Keeps a snapshot of the job so it survives job clean-up. */
export default (sequelize, DataTypes) => {
  const Application = sequelize.define(
    'Application',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      jobId: { type: DataTypes.UUID },
      title: { type: DataTypes.STRING(500), allowNull: false },
      company: { type: DataTypes.STRING(255), allowNull: false },
      location: { type: DataTypes.STRING(500) },
      url: { type: DataTypes.TEXT },
      source: { type: DataTypes.STRING(120) },
      market: { type: DataTypes.STRING(20) },
      status: {
        type: DataTypes.STRING(20),
        allowNull: false,
        defaultValue: 'saved',
        validate: { isIn: [APPLICATION_STATUSES] },
      },
      notes: { type: DataTypes.TEXT },
      appliedAt: { type: DataTypes.DATE },
      nextStepAt: { type: DataTypes.DATE },
      // When to remind you to follow up (set when a card moves to "applied"; null = no reminder).
      followUpAt: { type: DataTypes.DATE },
      // [{ status, at }]
      timeline: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    },
    { tableName: 'applications', indexes: [{ unique: true, fields: ['job_id'] }, { fields: ['status'] }] },
  );

  Application.associate = (db) => {
    Application.belongsTo(db.Job, { foreignKey: 'jobId', as: 'job', onDelete: 'SET NULL' });
  };

  return Application;
};
