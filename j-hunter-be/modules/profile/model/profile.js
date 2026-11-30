/** Single-row profile (id = 1) used for match scoring, search keywords and alerts. */
export default (sequelize, DataTypes) => {
  const Profile = sequelize.define(
    'Profile',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, defaultValue: 1 },
      name: { type: DataTypes.STRING(120) },
      yearsExperience: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 3 },
      // [{ name, core }]
      skills: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      preferredTitles: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      searchKeywords: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      avoidKeywords: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      preferredCities: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      // Jobs from these companies, or with these words in the title, are hidden automatically.
      blockedCompanies: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      hiddenTitleWords: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      alertMinScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 60 },
      lastVisitAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    },
    { tableName: 'profile' },
  );

  return Profile;
};
