// models/AbsenceRequest.js
module.exports = (sequelize, DataTypes) => {
  const AbsenceRequest = sequelize.define(
    "AbsenceRequest",
    {
      // 신청 학생
      student_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      // 과목
      course_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      // 출석 세션
      session_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },

      // 사유 유형 (병결/공가/기타 등)
      reason_type: {
        type: DataTypes.STRING,
        allowNull: false,
      },

      // 사유 설명
      reason_text: {
        type: DataTypes.TEXT,
        allowNull: false,
      },

      // 🔽 파일 첨부
      attachment_path: {
      type: DataTypes.STRING,
      allowNull: true,
      },
      attachment_original_name: {
      type: DataTypes.STRING,
      allowNull: true,
      },

      // 신청 타이밍: 출석 전(before) / 출석 후(after)
      request_timing: {
        type: DataTypes.ENUM("before", "after"),
        allowNull: false,
        defaultValue: "after",
      },

      // 상태: 0 대기, 1 승인, 2 반려
      status: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },

      // 교수 코멘트(반려 사유 등)
      review_comment: {
        type: DataTypes.TEXT,
        allowNull: true,
      },

      // (선택) 증빙 파일 경로/URL
      attachment_url: {
        type: DataTypes.STRING,
        allowNull: true,
      },
    },
    {
      tableName: "absence_requests",
      underscored: true,
    }
  );

  AbsenceRequest.associate = (models) => {
    // 신청 학생
    AbsenceRequest.belongsTo(models.User, {
      foreignKey: "student_id",
      as: "Student",
    });

    // 과목
    AbsenceRequest.belongsTo(models.Course, {
      foreignKey: "course_id",
      as: "Course",
    });

    // 출석 세션
    AbsenceRequest.belongsTo(models.AttendanceSession, {
      foreignKey: "session_id",
      as: "Session",
    });
  };

  return AbsenceRequest;
};
