// models/vote.js(투표설정)
module.exports = (sequelize, DataTypes) => {
  const Vote = sequelize.define("Vote", {
    course_id: { type: DataTypes.INTEGER, allowNull: false },
    title: { type: DataTypes.STRING, allowNull: false },
    content: { type: DataTypes.TEXT },
    // ⭐️ 선택지(Array) 및 결과(Object)를 저장할 컬럼
    result_data: { 
      type: DataTypes.TEXT, 
      allowNull: true,
      comment: "JSON string: { options: [], results: {} }"
    },
    status: { 
      type: DataTypes.ENUM("open", "closed"), 
      defaultValue: "open" 
    },
  }, { tableName: "votes", timestamps: true });

  Vote.associate = (models) => {
    Vote.belongsTo(models.Course, { foreignKey: "course_id" });
    Vote.hasMany(models.VoteResponse, { foreignKey: "vote_id", onDelete: "CASCADE" });
  };
  return Vote;
};