"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("absence_requests", "attachment_path", {
      type: Sequelize.STRING,
      allowNull: true,
      comment: "서버 저장 경로",
    });

    await queryInterface.addColumn(
      "absence_requests",
      "attachment_original_name",
      {
        type: Sequelize.STRING,
        allowNull: true,
        comment: "원본 파일명",
      }
    );

    await queryInterface.addColumn("absence_requests", "attachment_url", {
      type: Sequelize.STRING,
      allowNull: true,
      comment: "다운로드 URL",
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn(
      "absence_requests",
      "attachment_path"
    );
    await queryInterface.removeColumn(
      "absence_requests",
      "attachment_original_name"
    );
    await queryInterface.removeColumn(
      "absence_requests",
      "attachment_url"
    );
  },
};
