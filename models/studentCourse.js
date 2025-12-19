// models/studentCourse.js
// 학생-과목 연결 테이블 (수강생 관리)

module.exports = (sequelize, DataTypes) => {
  const StudentCourse = sequelize.define(
    "StudentCourse",
    {
      student_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      course_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
    },
    {
      tableName: "student_courses",
      timestamps: true,
    }
  );

  StudentCourse.associate = (models) => {
    StudentCourse.belongsTo(models.User, { foreignKey: "student_id" });
    StudentCourse.belongsTo(models.Course, { foreignKey: "course_id" });
  };

  return StudentCourse;
};

