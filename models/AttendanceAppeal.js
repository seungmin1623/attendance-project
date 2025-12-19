// models/AttendanceAppeal.js
// ✅ 출석 이의 신청 모델 (학생 → 교수)

module.exports = (sequelize, DataTypes) => {
  const AttendanceAppeal = sequelize.define(
    "AttendanceAppeal",
    {
      attendance_record_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      student_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      message: {
        // 학생 이의 사유 메시지
        type: DataTypes.TEXT,
        allowNull: false,
      },

      status: {
        // 0: 대기, 1: 승인, 2: 반려
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
    },
    {
      tableName: "attendance_appeals",
      timestamps: true,
    }
  );

  AttendanceAppeal.associate = (models) => {
    AttendanceAppeal.belongsTo(models.AttendanceRecord, {
      foreignKey: "attendance_record_id",
    });

    AttendanceAppeal.belongsTo(models.User, {
      foreignKey: "student_id",
    });
  };

  return AttendanceAppeal;
};
