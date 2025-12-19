// models/AttendanceCorrection.js
// ✅ 출석 이의 승인 시 정정 기록 모델

module.exports = (sequelize, DataTypes) => {
  const AttendanceCorrection = sequelize.define(
    "AttendanceCorrection",
    {
      appeal_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      instructor_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      before_status: {
        // 정정 전 출석 상태 (2: 지각, 3: 결석)
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      after_status: {
        // 정정 후 출석 상태 (항상 1: 출석)
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },

      comment: {
        // 교원 코멘트 (선택)
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: "attendance_corrections",
      timestamps: true,
    }
  );

  AttendanceCorrection.associate = (models) => {
    AttendanceCorrection.belongsTo(models.AttendanceAppeal, {
      foreignKey: "appeal_id",
    });

    AttendanceCorrection.belongsTo(models.User, {
      foreignKey: "instructor_id",
    });
  };

  return AttendanceCorrection;
};
