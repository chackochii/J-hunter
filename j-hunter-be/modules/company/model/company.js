/**
 * One company's public careers board (Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee, Workday).
 * Built-in companies come from config/companies.js; the rest are added on the Sources page.
 */
export default (sequelize, DataTypes) => {
  const Company = sequelize.define(
    'Company',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      // The connector that reads it: a key from COMPANY_ATS (modules/source/connectors/index.js).
      ats: { type: DataTypes.STRING(30), allowNull: false },
      // The company's id on that board. Workday: "<tenant>.wdN/<site>".
      slug: { type: DataTypes.STRING(200), allowNull: false },
      name: { type: DataTypes.STRING(120), allowNull: false },
      // Switched-off companies are skipped by the refresh.
      enabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      // From config/companies.js: can be switched off, not removed (it would come back at start-up).
      builtIn: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      // What the board had when the company was added: open postings, and how many are relevant to you.
      checkedAt: { type: DataTypes.DATE },
      checkedTotal: { type: DataTypes.INTEGER },
      checkedRelevant: { type: DataTypes.INTEGER },
    },
    { tableName: 'companies', indexes: [{ unique: true, fields: ['ats', 'slug'] }] },
  );

  return Company;
};
