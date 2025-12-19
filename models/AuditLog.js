module.exports = (sequelize, DataTypes) => {
  const AuditLog = sequelize.define(
    "AuditLog",
    {
      actor_user_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      actor_role: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      action_type: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      target_type: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      target_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      description: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      ip_address: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      user_agent: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: "audit_logs",
      underscored: true,
      timestamps: true,
    }
  );

  AuditLog.associate = models => {
    AuditLog.belongsTo(models.User, {
      foreignKey: "actor_user_id",
      onDelete: "SET NULL",
    });
  };

  return AuditLog;
};
