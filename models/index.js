'use strict';

const fs = require('fs');
const path = require('path');
const Sequelize = require('sequelize');
const process = require('process');

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || 'development';
const config = require(__dirname + '/../config/config.json')[env];

const db = {};

let sequelize;
if (config.use_env_variable) {
  sequelize = new Sequelize(process.env[config.use_env_variable], config);
} else {
  sequelize = new Sequelize(
    config.database,
    config.username,
    config.password,
    config
  );
}

// ===============================
// 모든 모델 로드
// ===============================
fs.readdirSync(__dirname)
  .filter(file => (
    file.indexOf('.') !== 0 &&
    file !== basename &&
    file.slice(-3) === '.js'
  ))
  .forEach(file => {
    const model = require(path.join(__dirname, file))(
      sequelize,
      Sequelize.DataTypes
    );
    db[model.name] = model;
  });

// ===============================
// ⭐ 여기서 연관관계 정의 ⭐
// ===============================
const { AttendanceRecord, AttendanceAppeal } = db;

AttendanceRecord.hasMany(AttendanceAppeal, {
  foreignKey: "attendance_record_id",
  onDelete: "CASCADE",
});

AttendanceAppeal.belongsTo(AttendanceRecord, {
  foreignKey: "attendance_record_id",
});

// ===============================
// 모델별 associate 호출
// ===============================
Object.keys(db).forEach(modelName => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;
