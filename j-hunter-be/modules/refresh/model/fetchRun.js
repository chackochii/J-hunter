/** History of refresh runs. */
export default (sequelize, DataTypes) => {
  const FetchRun = sequelize.define(
    'FetchRun',
    {
      id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
      trigger: { type: DataTypes.STRING(20), allowNull: false }, // manual | cron | startup | cli
      status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'running' },
      startedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      finishedAt: { type: DataTypes.DATE },
      totals: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      perSource: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      error: { type: DataTypes.TEXT },
    },
    { tableName: 'fetch_runs', indexes: [{ fields: ['started_at'] }] },
  );

  return FetchRun;
};
