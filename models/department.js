// Department 모델: departments 테이블 구조 정의
module.exports = (sequelize, DataTypes) => {
  const Department = sequelize.define("Department", {

    // 학과 이름
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    }
  });

  Department.associate = (models) => {
  // 한 학과에는 여러 사용자(교수/학생)가 속할 수 있음
  Department.hasMany(models.User, { foreignKey: "department_id", as: "Users" });

  // 한 학과는 여러 과목을 가짐
  Department.hasMany(models.Course, { foreignKey: "department_id" });
};

  return Department;
};

