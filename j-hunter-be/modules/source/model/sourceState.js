/** Latest status per source (shown on the Sources page). */
export default (sequelize, DataTypes) => {
  const SourceState = sequelize.define(
    'SourceState',
    {
      key: { type: DataTypes.STRING(40), primaryKey: true },
      lastRunAt: { type: DataTypes.DATE },
      lastSuccessAt: { type: DataTypes.DATE },
      lastStatus: { type: DataTypes.STRING(20) }, // ok | error | skipped | disabled
      lastError: { type: DataTypes.TEXT },
      lastFetched: { type: DataTypes.INTEGER, defaultValue: 0 },
      lastKept: { type: DataTypes.INTEGER, defaultValue: 0 },
      lastNew: { type: DataTypes.INTEGER, defaultValue: 0 },
      lastDurationMs: { type: DataTypes.INTEGER, defaultValue: 0 },
    },
    { tableName: 'source_states' },
  );

  return SourceState;
};
