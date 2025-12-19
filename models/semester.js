// models/semester.js
module.exports = (sequelize, DataTypes) => {
  const Semester = sequelize.define("Semester", {
    // 예: "2024-1", "2024-2", ...
    name: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },
    is_current: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    }
  });

  Semester.associate = (models) => {
    // 한 학기는 여러 과목을 가질 수 있음
    Semester.hasMany(models.Course, { foreignKey: "semester_id" });
  };

  return Semester;
};

