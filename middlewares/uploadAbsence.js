const multer = require("multer");
const path = require("path");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/absence");
  },
  filename: (req, file, cb) => {
    // ⭐ 한글 파일명 복원
    const originalName = Buffer.from(
      file.originalname,
      "latin1"
    ).toString("utf8");

    const ext = path.extname(originalName);
    const filename =
      Date.now() + "-" + Math.round(Math.random() * 1e9) + ext;

    // ⭐ 컨트롤러에서 쓰도록 저장
    req.originalFileName = originalName;

    cb(null, filename);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("허용되지 않은 파일 형식입니다."), false);
  }
};

const uploadAbsence = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 },
});

module.exports = uploadAbsence;
