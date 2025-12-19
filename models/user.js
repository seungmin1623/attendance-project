// User 모델: users 테이블 구조를 정의하는 파일
module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define("User", {

    // 사용자 이름
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    // 사용자 로그인 ID (교번/학번/관리자ID)
    user_id: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: false, // 중복 불가
    },

    // 해시된 비밀번호(bcrypt로 저장됨)
    password: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    // 역할(관리자 / 강사 / 학생)
    role: {
      type: DataTypes.ENUM("admin", "instructor", "student"),
      allowNull: false,
    },

    // 계정 생성 시 학과 선택(교수, 학생)
    department_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  });

  // 모델 간 관계: 유저는 여러 과목을 담당할 수 있음 (교수일 경우)
  User.associate = (models) => {
    User.hasMany(models.Course, { foreignKey: "instructor_id" });
    User.belongsTo(models.Department, {foreignKey: "department_id", as: "Department"});
  };

  return User;
};

