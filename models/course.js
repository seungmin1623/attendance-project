module.exports = (sequelize, DataTypes) => {
  const Course = sequelize.define("Course", {
    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    semester_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },

    department_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    instructor_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  });

  Course.associate = (models) => {
    Course.belongsTo(models.User, {
      foreignKey: "instructor_id",
      as: "Instructor",
    });

    Course.belongsTo(models.Department, {
      foreignKey: "department_id",
    });

    Course.belongsTo(models.Semester, {
      foreignKey: "semester_id",
    });
  };

  return Course;
};
