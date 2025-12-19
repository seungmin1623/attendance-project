//메시지

module.exports = (sequelize, DataTypes) => {
  const Message = sequelize.define("Message", {
    sender_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    receiver_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    course_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    is_read: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
  }, {
    timestamps: true   // ⭐ 이거 추가
  });

  Message.associate = (models) => {
    Message.belongsTo(models.User, { foreignKey: "sender_id", as: "Sender" });
    Message.belongsTo(models.User, { foreignKey: "receiver_id", as: "Receiver" });
    Message.belongsTo(models.Course, { foreignKey: "course_id" });
  };

  return Message;
};