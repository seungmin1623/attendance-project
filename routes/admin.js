const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const checkAdmin = require("../middlewares/checkAdmin");
const multer = require("multer");
const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// 1. 관리자 메인 및 통계
// ==========================================

// 관리자 메인 페이지
router.get("/dashboard", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 메인']
    // #swagger.summary = '관리자 대시보드 페이지'
    res.send(`
        <h1>관리자 페이지</h1>
        <p>관리자님 환영합니다.</p>
        <ul>
            <li>/admin/departments → 학과 관리</li>
            <li>/admin/users → 사용자(교수/학생) 관리</li>
            <li>/admin/courses → 과목 관리</li>
        </ul>
    `);
});

// 관리자 종합 통계 지표 
router.get("/stats", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 통계 및 로그']
    // #swagger.summary = '시스템 종합 통계 조회'
    adminController.getAdminStats(req, res);
});

// 관리자 리포트 (감사 로그)
router.get("/audit-logs", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 통계 및 로그']
    // #swagger.summary = '감사 로그 목록 조회'
    adminController.getAuditLogs(req, res);
});

// 에러 발견 후 해결 완료 반영
router.put("/audit-logs/:id/resolve", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 통계 및 로그']
    // #swagger.summary = '에러 로그 해결 상태로 변경'
    adminController.resolveErrorLog(req, res);
});

// ==========================================
// 2. 사용자 관리 (관리자/교수/학생)
// ==========================================

// 사용자 생성
router.post("/users", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '새로운 사용자 등록'
    adminController.createUser(req, res);
});

// 사용자 목록 조회
router.get("/users", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '사용자 전체 목록 조회'
    adminController.getUser(req, res);
});

// 단일 사용자 조회
router.get("/users/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '특정 사용자 상세 정보 조회'
    adminController.getUserById(req, res);
});

// 사용자 수정
router.put("/users/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '사용자 정보 수정'
    adminController.updateUser(req, res);
});

// 사용자 삭제
router.delete("/users/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '사용자 계정 삭제'
    adminController.deleteUser(req, res);
});

// 엑셀파일 활용해 사용자 추가 
router.post("/users/upload-excel", checkAdmin, upload.single("file"), (req, res) => {
    // #swagger.tags = ['Admin - 사용자 관리']
    // #swagger.summary = '엑셀 파일을 통한 사용자 일괄 등록'
    adminController.uploadExcelUsers(req, res);
});

// ==========================================
// 3. 학과 관리
// ==========================================

// 학과 생성
router.post("/departments", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학과 관리']
    // #swagger.summary = '새로운 학과 생성'
    adminController.createDepartment(req, res);
});

// 학과 목록 조회
router.get("/departments", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학과 관리']
    // #swagger.summary = '전체 학과 목록 조회'
    adminController.getDepartments(req, res);
});

// 단일 학과 조회
router.get("/departments/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학과 관리']
    // #swagger.summary = '특정 학과 정보 조회'
    adminController.getDepartment(req, res);
});

// 학과 정보 수정
router.put("/departments/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학과 관리']
    // #swagger.summary = '학과 정보 수정'
    adminController.updateDepartment(req, res);
});

// 학과 삭제
router.delete("/departments/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학과 관리']
    // #swagger.summary = '학과 삭제'
    adminController.deleteDepartment(req, res);
});

// ==========================================
// 4. 학기 관리
// ==========================================

// 학기 생성
router.post("/semesters", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '새로운 학기 추가'
    adminController.createSemester(req, res);
});

// 학기 목록 조회
router.get("/semesters", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '전체 학기 리스트 조회'
    adminController.getSemesters(req, res);
});

// 단일 학기 조회
router.get("/semesters/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '특정 학기 정보 조회'
    adminController.getSemesterById(req, res);
});

// 학기 수정
router.put("/semesters/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '학기 명칭 및 정보 수정'
    adminController.updateSemester(req, res);
});

// 학기 삭제
router.delete("/semesters/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '학기 삭제'
    adminController.deleteSemester(req, res);
});

// 현재 학기 설정
router.put("/semesters/set-current/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 학기 관리']
    // #swagger.summary = '시스템 활성 학기 설정'
    adminController.setCurrentSemester(req, res);
});

// ==========================================
// 5. 과목 관리
// ==========================================

// 과목 생성
router.post("/courses", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '새로운 과목 생성'
    adminController.createCourse(req, res);
});

// 과목 목록 조회
router.get("/courses", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '전체 과목 목록 조회 (학기 필터 가능)'
    adminController.getCourses(req, res);
});

// 단일 과목 조회
router.get("/courses/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '특정 과목 상세 조회'
    adminController.getCourseById(req, res);
});

// 과목 수정
router.put("/courses/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목 정보 수정'
    adminController.updateCourse(req, res);
});

// 과목 삭제
router.delete("/courses/:id", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목 삭제'
    adminController.deleteCourse(req, res);
});

// 교수 → 과목 배정
router.post("/courses/:courseId/instructor", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목에 담당 교수 배정'
    adminController.assignInstructorToCourse(req, res);
});

// 과목에 학생 수강 등록
router.post("/courses/:courseId/students", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목에 수강 학생 추가'
    adminController.addStudentToCourse(req, res);
});

// 과목에 등록된 학생 목록 조회
router.get("/courses/:courseId/students", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목별 수강 학생 목록 조회'
    adminController.getStudentsInCourse(req, res);
});

// 과목에서 학생 수강 취소
router.delete("/courses/:courseId/students/:studentId", checkAdmin, (req, res) => {
    // #swagger.tags = ['Admin - 과목 관리']
    // #swagger.summary = '과목에서 학생 수강 철회'
    adminController.removeStudentFromCourse(req, res);
});

module.exports = router;