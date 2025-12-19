// models/attendanceSession.js
// ✅ 주차별 출석 세션 모델

module.exports = (sequelize, DataTypes) => {
  const AttendanceSession = sequelize.define(
    "AttendanceSession",
    {
      course_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      week: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      mode: {
        // manual / electronic
        type: DataTypes.STRING,
        allowNull: true, // 방식 선택 전에는 null
      },
      state: {
        // waiting / open / closed / edit
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "waiting",
      },
      start_time: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      end_time: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      locked: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: "attendance_sessions",
      timestamps: true,
    }
  );

  AttendanceSession.associate = (models) => {
  AttendanceSession.belongsTo(models.Course, {
    foreignKey: "course_id",
  });

  AttendanceSession.hasMany(models.AttendanceRecord, {
    foreignKey: "session_id",
    onDelete: "CASCADE",
  });
};

  return AttendanceSession;
};

