export const MARKETS = ['remote_india', 'remote_global', 'india_office'];
export const WORK_MODES = ['remote', 'hybrid', 'onsite'];

/** One job posting, de-duplicated across sources by `fingerprint`. */
export default (sequelize, DataTypes) => {
  const Job = sequelize.define(
    'Job',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      source: { type: DataTypes.STRING(40), allowNull: false },
      sourceJobId: { type: DataTypes.STRING(255) },
      // Every place this job was seen: [{ key, name, url }]
      sources: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      title: { type: DataTypes.STRING(500), allowNull: false },
      company: { type: DataTypes.STRING(255), allowNull: false, defaultValue: 'Unknown' },
      companyLogo: { type: DataTypes.TEXT },
      location: { type: DataTypes.STRING(500) },
      market: { type: DataTypes.STRING(20), allowNull: false, validate: { isIn: [MARKETS] } },
      workMode: { type: DataTypes.STRING(10), allowNull: false, validate: { isIn: [WORK_MODES] } },
      // true = open to candidates in India, false = restricted elsewhere, null = unclear
      indiaEligible: { type: DataTypes.BOOLEAN },
      employmentType: { type: DataTypes.STRING(100) },
      seniority: { type: DataTypes.STRING(100) },
      salaryMin: { type: DataTypes.FLOAT },
      salaryMax: { type: DataTypes.FLOAT },
      salaryCurrency: { type: DataTypes.STRING(10) },
      salaryPeriod: { type: DataTypes.STRING(20) },
      salaryText: { type: DataTypes.STRING(255) },
      tags: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      excerpt: { type: DataTypes.TEXT },
      descriptionHtml: { type: DataTypes.TEXT },
      descriptionText: { type: DataTypes.TEXT },
      url: { type: DataTypes.TEXT, allowNull: false },
      postedAt: { type: DataTypes.DATE },
      firstSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      lastSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      score: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      scoreDetails: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      hidden: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    {
      tableName: 'jobs',
      indexes: [
        { unique: true, fields: ['fingerprint'] },
        { fields: ['market'] },
        { fields: ['score'] },
        { fields: ['posted_at'] },
        { fields: ['first_seen_at'] },
        { fields: ['source'] },
      ],
    },
  );

  Job.associate = (db) => {
    Job.hasOne(db.Application, { foreignKey: 'jobId', as: 'application', onDelete: 'SET NULL' });
  };

  return Job;
};
