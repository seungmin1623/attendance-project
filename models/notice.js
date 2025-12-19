//공지 내용저장소

// models/notice.js
const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  const Notice = sequelize.define("Notice", {
    course_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
  }, {
    tableName: "notices",
    timestamps: true,
  });

  Notice.associate = (models) => {
    Notice.belongsTo(models.Course, { foreignKey: "course_id" });
  };

  return Notice;
};