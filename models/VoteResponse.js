// models/voteResponse.js (학생응답)
module.exports = (sequelize, DataTypes) => {
  const VoteResponse = sequelize.define("VoteResponse", {
    vote_id: { type: DataTypes.INTEGER, allowNull: false },
    student_id: { type: DataTypes.INTEGER, allowNull: false },
    choice: { type: DataTypes.STRING, allowNull: false }
  }, { tableName: "vote_responses", timestamps: true });

  VoteResponse.associate = (models) => {
    VoteResponse.belongsTo(models.Vote, { foreignKey: "vote_id" });
    VoteResponse.belongsTo(models.User, { foreignKey: "student_id" });
  };
  return VoteResponse;
};