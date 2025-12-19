// models/attendanceRecord.js
// ✅ 학생별 출석 상태 저장 모델 (0~4)

module.exports = (sequelize, DataTypes) => {
  const AttendanceRecord = sequelize.define(
    "AttendanceRecord",
    {
      session_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      student_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      status: {
        // 0: 미정, 1: 출석, 2: 지각, 3: 결석, 4: 공결
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
    },
    {
      tableName: "attendance_records",
      timestamps: true,
    }
  );

  AttendanceRecord.associate = (models) => {
  AttendanceRecord.belongsTo(models.AttendanceSession, {
    foreignKey: "session_id",
  });

  AttendanceRecord.belongsTo(models.User, {
    foreignKey: "student_id",
  });
};

  return AttendanceRecord;
};

