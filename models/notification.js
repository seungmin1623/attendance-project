////알림 (메시지/ 공지 등)

module.exports = (sequelize, DataTypes) => {
  const Notification = sequelize.define(
    "Notification",
    {
      user_id: {//알림 수신자
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      type: {//attendance, notice, vote, warning
        type: DataTypes.STRING, // notice, vote, attendance, warning
        allowNull: false,
      },
      title: {//알림 제목
        type: DataTypes.STRING,
        allowNull: false,
      },
      message: {//알림 제목
        type: DataTypes.TEXT,
        allowNull: false,
      },
      course_id: {//관련 과목, 없을 수도 있음
        type: DataTypes.INTEGER,
        allowNull: true,
      },

      content: {
      type: DataTypes.TEXT,
      allowNull: true
    },

      link_url: {//클릭 시 이동 경로
        type: DataTypes.STRING,
        allowNull: true,
      },
      is_read: {//읽음 여부
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
    },
    {
      tableName: "notifications",
      underscored: true,
    }
  );

  Notification.associate = db => {
    Notification.belongsTo(db.User, {
      foreignKey: "user_id",
      onDelete: "CASCADE",
    });

    Notification.belongsTo(db.Course, {
      foreignKey: "course_id",
      onDelete: "SET NULL",
    });
  };

  return Notification;
};