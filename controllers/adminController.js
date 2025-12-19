// Sequelize 모델 불러오기
const bcrypt = require("bcrypt");
const { AttendanceRecord, AbsenceRequest, User, sequelize, Department, Course, Semester, StudentCourse } = require("../models");
const xlsx = require("xlsx");
const writeAuditLog = require("../utils/auditLogger");
const ACTION_TYPES = require("../utils/actionTypes");

/* ------------------------------------
   사용자(User) 생성 기능
   ------------------------------------ */
exports.createUser = async (req, res) => {
  const { name, user_id, password, role, department_id } = req.body;

  if (role === "admin") {
     return res.status(400).json({ error: "관리자 계정은 생성할 수 없습니다." });}

  try {
    // 1) 비밀번호 암호화
    const hashedPassword = await bcrypt.hash(password, 10);

    // 2) Sequelize를 사용해 사용자 생성
    await User.create({
      name,
      user_id,
      password: hashedPassword,
      role,
      department_id: department_id || null
    });

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.CREATE_USER,
      targetType: "User",
      targetId: user_id,
      description: `사용자 생성 (${name}, role=${role})`,
    });


    return res.json({ message: "사용자 등록 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "사용자 생성 중 오류 발생" });
  }
};

/* ------------------------------------
   사용자 목록 조회 기능
   ------------------------------------ */
exports.getUser = async (req, res) => {
  try {
    const where = {};

    // role 필터링 지원 (교수/학생 목록 따로 불러오기 위해)
    if (req.query.role) {
      where.role = req.query.role;
    }

    const users = await User.findAll({
      where,
      include: [
        {
          model: Department,
          as: "Department",
          attributes: ["name"]
        }
      ],
      order: [["id", "ASC"]]
    });

    return res.json(users);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "사용자 조회 중 오류 발생" });
  }
};

/* ------------------------------------
   단일 사용자 조회 기능
   ------------------------------------ */
exports.getUserById = async (req, res) => {
  const { id } = req.params;

  try {
    const user = await User.findByPk(id, {
      attributes: { exclude: ["password"] } // 비밀번호는 보내지 않음
    });

    if (!user) {
      return res.status(404).json({ error: "해당 사용자가 존재하지 않습니다." });
    }

    return res.json(user);

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "사용자 조회 중 오류 발생" });
  }
};


/* ------------------------------------
   사용자 수정 기능
   ------------------------------------ */
exports.updateUser = async (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  try {
    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({error: "해당 ID의 사용자가 존재하지 않습니다.",});
    }
    if (user.role === "admin") {
       return res.status(400).json({ error: "관리자 계정은 수정할 수 없습니다." });}
    const validFields = Object.keys(User.rawAttributes);// body안에 있는 값들 전부 읽어옴
    const invalidFields = Object.keys(updates).filter(key => !validFields.includes(key));//해당 요소가 존재하는지 판별

    if (invalidFields.length > 0) {
      return res.status(400).json({
        error: `존재하지 않는 필드입니다: ${invalidFields.join(", ")}`});//없는요소라면 오류 메시지
    }
    if (updates.password) {
      updates.password = await bcrypt.hash(updates.password, 10);    //비밀번호 들어오면 업데이트 후에 다시암호화
    }
    await User.update(updates, {
      where: { id },// body내용 그대로 긁어와서 변경 ==>복수선택가능
    });

    // 🔐 비밀번호 변경 감사 로그 (password가 변경된 경우만)
    if (updates.password) {
      await writeAuditLog(req, {
        actionType: ACTION_TYPES.CHANGE_PASSWORD,
        targetType: "User",
        targetId: id,
        description: `비밀번호 변경 (userId=${id})`,
      });
    }

    return res.json({message: "사용자 정보 수정 완료",});
  } catch (err) {
    console.error(err);
    return res.status(500).json({error: "사용자 수정 중 오류 발생"});
  }
};

/* ------------------------------------
   사용자 삭제 기능
   ------------------------------------ */
exports.deleteUser = async (req, res) => {
  const { id } = req.params;

  try {
    const user = await User.findByPk(id);

    if (!user) {
      return res.status(404).json({
        error: "해당 사용자가 존재하지 않습니다."
      });
    }

    // 관리자 삭제를 금지
    if (user.role === "admin") {
       return res.status(400).json({ error: "관리자는 삭제할 수 없습니다." });
     }

    await User.destroy({ where: { id } });

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.DELETE_USER,
      targetType: "User",
      targetId: id,
      description: `사용자 삭제 (id=${id})`,
    });


    return res.json({ message: "사용자 삭제 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "사용자 삭제 중 오류 발생" });
  }
};

/* ------------------------------------
   엑셀 업로드 → 사용자 대량 등록
------------------------------------ */

exports.uploadExcelUsers = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "엑셀 파일이 없습니다." });
    }

    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = xlsx.utils.sheet_to_json(sheet);

    for (const row of rows) {

      // 값 강제 문자열화 + 공백제거
      const name = String(row.name || "").trim();
      const user_id = String(row.user_id || "").trim();
      const passwordRaw = String(row.password || "").trim();
      const role = String(row.role || "").trim();

      // 필수값 체크
      if (!name || !user_id || !passwordRaw || !role) {
        return res.status(400).json({ 
          error: `필수 값 누락 → ${JSON.stringify(row)}`
        });
      }

      // role 검증
      const validRoles = ["admin", "instructor", "student"];
      if (!validRoles.includes(role)) {
        return res.status(400).json({
          error: `role 오류 (${role}) → admin, instructor, student만 허용`
        });
      }

      const hashed = await bcrypt.hash(passwordRaw, 10);

      await User.create({
        name,
        user_id,
        password: hashed,
        role,
        department_id: row.department_id ?? null
      });
    }

    return res.json({ message: "엑셀 업로드 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "엑셀 처리 중 오류 발생" });
  }
};

/* ------------------------------------
   학과(Department) 생성 기능
   ------------------------------------ */
exports.createDepartment = async (req, res) => {
  const { name } = req.body;

  try {
    const existingDept = await Department.findOne({ where: { name } });
    if (existingDept) {
      return res.status(400).json({
        error: "이미 존재하는 학과입니다."
      });
    }

    await Department.create({ name });
    return res.json({ message: "학과 생성 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학과 생성 중 오류 발생" });
  }
};

/* ------------------------------------
   학과 목록 조회 기능
   ------------------------------------ */
exports.getDepartments = async (req, res) => {
  try {
    const list = await Department.findAll(); // 전체 학과 조회
    return res.json(list);

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학과 조회 중 오류 발생" });
  }
};

/* ------------------------------------
   단일 학과 조회(스크롤에서 학과 선택 시 입력 창에 채우는 기능)
   ------------------------------------ */
exports.getDepartment = async (req, res) => {
  const { id } = req.params;
  const dept = await Department.findByPk(id);

  if (!dept) return res.status(404).json({ error: "학과가 존재하지 않습니다." });
  return res.json(dept);
};


/* ------------------------------------
   학과 수정 기능
   ------------------------------------ */
exports.updateDepartment = async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;

  try {
    const department = await Department.findByPk(id);
    if (!department) {
      return res.status(404).json({error: "해당 학과가 존재하지 않습니다.",});
    }

    await Department.update({ name }, { where: { id } });
    return res.json({ message: "학과 수정 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학과 수정 중 오류 발생" });
  }
};

/* ------------------------------------
   학과 삭제 기능
   ------------------------------------ */
exports.deleteDepartment = async (req, res) => {
  const { id } = req.params;

  try {
    const department = await Department.findByPk(id);
    if (!department) {
      return res.status(404).json({error: "해당 학과가 존재하지 않습니다.",});
    }

    await Department.destroy({ where: { id } });
    return res.json({ message: "학과 삭제 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학과 삭제 중 오류 발생" });
  }
};

// 현재 학기 이름/ID를 구하는 헬퍼 함수
async function getCurrentSemesterId() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;

  let name = null;

  // 1학기: 3~6월, 2학기: 9~12월
  if (month >= 3 && month <= 6) {
    name = `${year}-1`;
  } else if (month >= 9 && month <= 12) {
    name = `${year}-2`;
  } else {
    // 비학기 기간(1~2월, 7~8월) → 제한 없음
    return null;
  }

  const semester = await Semester.findOne({ where: { name } });
  return semester ? semester.id : null;
}

// 현재 학기 설정
exports.setCurrentSemester = async (req, res) => {
  try {
    const { id } = req.params;

    // 모든 학기를 현재학기 아니도록 만들기
    await Semester.update({ is_current: false }, { where: {} });

    // 선택한 학기를 현재학기로 설정
    await Semester.update({ is_current: true }, { where: { id } });

    res.json({ message: "현재 학기 설정 완료" });
  } catch (error) {
    console.error("현재 학기 설정 오류:", error);
    res.status(500).json({ error: "서버 오류" });
  }
};

/* ------------------------------------
   학기(Semester) 생성 기능
   ------------------------------------ */
exports.createSemester = async (req, res) => {
  const { name } = req.body;

  try {
    // 1) 필수 입력 확인
    if (!name) {
      return res.status(400).json({ error: "학기 이름(name)은 필수입니다." });
    }

    // 2) 형식 검사 (YYYY-1 또는 YYYY-2)
    const regex = /^[0-9]{4}-(1|2)$/;
    if (!regex.test(name)) {
      return res.status(400).json({
        error: "학기 형식이 잘못되었습니다. 예: 2025-1 또는 2025-2"
      });
    }

    // 3) 중복 검사
    const exists = await Semester.findOne({ where: { name } });
    if (exists) {
      return res.status(400).json({ error: "이미 존재하는 학기입니다." });
    }

    // 4) 생성
    const semester = await Semester.create({
      name,
      is_current: false,
    });

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.CREATE_SEMESTER,
      targetType: "Semester",
      targetId: semester.id,   // ✅ 정상
      description: `학기 생성 (${name})`,
    });


    return res.json({ message: "학기 생성 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학기 생성 중 오류 발생" });
  }
};

/* ------------------------------------
   학기(Semester) 목록 조회 기능
   ------------------------------------ */
exports.getSemesters = async (req, res) => {
  try {
    const list = await Semester.findAll({
      order: [["name", "DESC"]],
    });
    return res.json(list);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학기 조회 중 오류 발생" });
  }
};

/* ------------------------------------
   단일 학기 조회 기능
   ------------------------------------ */
exports.getSemesterById = async (req, res) => {
  const { id } = req.params;

  try {
    const semester = await Semester.findByPk(id);

    if (!semester) {
      return res.status(404).json({ error: "해당 학기가 존재하지 않습니다." });
    }

    return res.json(semester);

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학기 조회 중 오류 발생" });
  }
};

// 현재 학기 자동 설정
exports.autoSetCurrentSemester = async () => {
  try {
    const currentId = await getCurrentSemesterId();

    // 현재 날짜 기준 학기가 없으면 지나감
    if (!currentId) return;

    // DB에서 현재학기와 다른지 비교
    const already = await Semester.findOne({ where: { is_current: true } });

    // 이미 설정되어 있다면 수정하지 않음
    if (already && already.id === currentId) return;

    // 모두 false로 초기화
    await Semester.update({ is_current: false }, { where: {} });

    // 현재 학기 true 설정
    await Semester.update({ is_current: true }, { where: { id: currentId } });

    console.log("✅ 자동 학기 설정 완료:", currentId);

  } catch (err) {
    console.error("자동 학기 설정 오류:", err);
  }
};

/* ------------------------------------
   학기 수정 기능
   ------------------------------------ */
exports.updateSemester = async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;

  try {
    const semester = await Semester.findByPk(id);
    if (!semester) {
      return res.status(404).json({ error: "해당 학기가 존재하지 않습니다." });
    }

    // 🔥 현재 학기 확인
    const now = new Date();
    const currentYear = now.getFullYear();
    const month = now.getMonth() + 1;

    let currentName = null;
    if (month >= 3 && month <= 6) currentName = `${currentYear}-1`;
    else if (month >= 9 && month <= 12) currentName = `${currentYear}-2`;

    if (currentName && semester.name === currentName) {
      return res.status(400).json({
        error: "현재 학기는 수정할 수 없습니다."
      });
    }

    // 입력값 검증
    const regex = /^[0-9]{4}-(1|2)$/;
    if (!regex.test(name)) {
      return res.status(400).json({ error: "학기 형식이 잘못되었습니다." });
    }

    // 중복 확인
    const exists = await Semester.findOne({ where: { name } });
    if (exists && exists.id !== Number(id)) {
      return res.status(400).json({ error: "이미 존재하는 학기입니다." });
    }

    await semester.update({ name });

    return res.json({ message: "학기 수정 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학기 수정 중 오류 발생" });
  }
};

/* ------------------------------------
   학기 삭제 기능
   ------------------------------------ */
exports.deleteSemester = async (req, res) => {
  const { id } = req.params;

  try {
    const semester = await Semester.findByPk(id);
    if (!semester) {
      return res.status(404).json({ error: "해당 학기가 존재하지 않습니다." });
    }

    // 🔥 현재 학기 보호
    const now = new Date();
    const currentYear = now.getFullYear();
    const month = now.getMonth() + 1;

    let currentName = null;
    if (month >= 3 && month <= 6) currentName = `${currentYear}-1`;
    else if (month >= 9 && month <= 12) currentName = `${currentYear}-2`;

    if (currentName && semester.name === currentName) {
      return res.status(400).json({
        error: "현재 학기는 삭제할 수 없습니다."
      });
    }

    await Semester.destroy({ where: { id } });

    return res.json({ message: "학기 삭제 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학기 삭제 중 오류 발생" });
  }
};

/* ------------------------------------
   과목(Course) 생성 기능
   ------------------------------------ */
exports.createCourse = async (req, res) => {
  const { name, semester_id, department_id, instructor_id } = req.body;

  try {
    // 기본 유효성 검증
    if (!name || !semester_id) {
      return res.status(400).json({ error: "과목명과 학기는 필수입니다." });
    }

    // 존재하는 학기인지 확인
    const semester = await Semester.findByPk(semester_id);
    if (!semester) {
      return res.status(400).json({ error: "존재하지 않는 학기입니다." });
    }

    const course = await Course.create({
      name,
      semester_id,
      department_id: department_id || null,
      instructor_id: instructor_id || null,
    });

    await writeAuditLog(req, {
      actionType: ACTION_TYPES.CREATE_COURSE,
      targetType: "Course",
      targetId: course.id,
      description: `과목 생성 (${name})`,
    });


    return res.json({ message: "과목 생성 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "과목 생성 중 오류 발생" });
  }
};

/* ------------------------------------
   과목 목록 조회 기능
   ------------------------------------ */
exports.getCourses = async (req, res) => {
  try {
    const where = {};
    if (req.query.semester_id) where.semester_id = req.query.semester_id;

    const courses = await Course.findAll({
      where,
      include: [
        {
          model: Department,
          attributes: ["name"]
        },
        {
          model: User,
          as: "Instructor",   // ★ alias 반드시 Instructor
          attributes: ["name"]
        }
      ],
      order: [["id", "ASC"]]
    });

    return res.json(courses);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "과목 조회 중 오류 발생" });
  }
};

/* ------------------------------------
   단일 과목 조회 기능
   ------------------------------------ */
exports.getCourseById = async (req, res) => {
  const { id } = req.params;

  try {
    // include를 넣어서 학기, 학과, 교수 모든 정보 함께 불러옴
    const course = await Course.findByPk(id, {
      include: [
        { model: Department, attributes: ["id", "name"] },
        { model: Semester, attributes: ["id", "name"] },
        { model: User, attributes: ["id", "name"], as: "Instructor" },
      ]
    });

    if (!course) {
      return res.status(404).json({ error: "해당 과목이 존재하지 않습니다." });
    }

    return res.json(course);

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "과목 조회 중 오류 발생" });
  }
};

/* ------------------------------------
   과목 수정 기능 (현재 학기 과목은 수정 불가)
   ------------------------------------ */
exports.updateCourse = async (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  try {
    const course = await Course.findByPk(id);
    if (!course) {
      return res.status(404).json({ error: "해당 과목이 존재하지 않습니다." });
    }

    const currentSemesterId = await getCurrentSemesterId();

    // 현재 학기 과목이면 수정 금지
    if (currentSemesterId && course.semester_id === currentSemesterId) {
      return res.status(400).json({
        error: "현재 학기에 개설된 과목은 수정할 수 없습니다."
      });
    }

    // semester_id를 변경하려는 경우, 존재하는 학기인지 확인
    if (updates.semester_id) {
      const semester = await Semester.findByPk(updates.semester_id);
      if (!semester) {
        return res.status(400).json({ error: "존재하지 않는 학기입니다." });
      }
    }

    await Course.update(updates, { where: { id } });
    return res.json({ message: "과목 수정 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "과목 수정 중 오류 발생" });
  }
};

/* ------------------------------------
   과목 삭제 기능 (현재 학기 과목은 삭제 불가)
   ------------------------------------ */
exports.deleteCourse = async (req, res) => {
  const { id } = req.params;

  try {
    const course = await Course.findByPk(id);
    if (!course) {
      return res.status(404).json({ error: "해당 과목이 존재하지 않습니다." });
    }

    const currentSemesterId = await getCurrentSemesterId();

    // 현재 학기 과목이면 삭제 금지
    if (currentSemesterId && course.semester_id === currentSemesterId) {
      return res.status(400).json({
        error: "현재 학기에 개설된 과목은 삭제할 수 없습니다."
      });
    }

    await Course.destroy({ where: { id } });
    return res.json({ message: "과목 삭제 완료" });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "과목 삭제 중 오류 발생" });
  }
};


/* ------------------------------------
   과목에 교수 배정
   ------------------------------------ */
// POST /admin/courses/:courseId/instructor
exports.assignInstructorToCourse = async (req, res) => {
  const { courseId } = req.params;
  const { instructor_id } = req.body;

  try {
    // 1) 과목 존재 여부
    const course = await Course.findByPk(courseId);
    if (!course) {
      return res.status(404).json({ error: "해당 과목이 존재하지 않습니다." });
    }

    // 2) 교수 계정 확인
    const instructor = await User.findByPk(instructor_id);
    if (!instructor || instructor.role !== "instructor") {
      return res.status(400).json({ error: "유효한 교수 계정이 아닙니다." });
    }

    // 3) 교수 배정
    course.instructor_id = instructor_id;
    await course.save();

    return res.json({
      message: "교수 배정 완료",
      course: {
        id: course.id,
        name: course.name,
        instructor_id: instructor_id
      }
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "교수 배정 오류" });
  }
};

/* ------------------------------------
   학생 → 과목 배정 (수강 등록)
   ------------------------------------ */
// POST /admin/courses/:courseId/students
exports.addStudentToCourse = async (req, res) => {
  const { courseId } = req.params;
  const { student_id } = req.body; // User 테이블의 PK(id)

  try {
    // 1) 과목 존재 여부 확인
    const course = await Course.findByPk(courseId);
    if (!course) {
      return res.status(404).json({ error: "해당 과목이 존재하지 않습니다." });
    }

    // 2) 학생 존재/역할 확인
    const student = await User.findByPk(student_id);
    if (!student || student.role !== "student") {
      return res.status(400).json({ error: "유효한 학생 계정이 아닙니다." });
    }

    // 3) 이미 등록되어 있는지 확인
    const exists = await StudentCourse.findOne({
      where: { course_id: courseId, student_id },
    });
    if (exists) {
      return res.status(400).json({ error: "이미 이 과목에 등록된 학생입니다." });
    }

    // 4) 수강 정보 생성
    await StudentCourse.create({
      course_id: courseId,
      student_id,
    });

    return res.json({ message: "수강 등록 완료" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "수강 등록 중 오류 발생" });
  }
};

/* ------------------------------------
   과목에 속한 학생 목록 조회
   ------------------------------------ */
// GET /admin/courses/:courseId/students
exports.getStudentsInCourse = async (req, res) => {
  const { courseId } = req.params;

  try {
    const students = await StudentCourse.findAll({
      where: { course_id: courseId },
      include: [
        {
          model: User,
          attributes: ["id", "user_id", "name"],
          include: [
            {
              model: Department,
              as: "Department",
              attributes: ["name"]
            }
          ]
        }
      ]
    });

    return res.json({
      students: students.map(sc => ({
        student_id: sc.User.id,
        user_id: sc.User.user_id,
        name: sc.User.name,
        Department: sc.User.Department
      }))
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "학생 목록 조회 오류" });
  }
};

/* ------------------------------------
   과목에서 학생 수강 취소
   ------------------------------------ */
// DELETE /admin/courses/:courseId/students/:studentId
exports.removeStudentFromCourse = async (req, res) => {
  const { courseId, studentId } = req.params;

  try {
    const deleted = await StudentCourse.destroy({
      where: { course_id: courseId, student_id: studentId },
    });

    if (!deleted) {
      return res.status(404).json({ error: "수강 정보가 존재하지 않습니다." });
    }

    return res.json({ message: "수강 취소 완료" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "수강 취소 중 오류 발생" });
  }
};

// 관리자 리포트 조회
// controllers/adminController.js

const { AuditLog } = require("../models");
const { Op } = require("sequelize");

exports.getAuditLogs = async (req, res) => {
  try {
    const { actionType, startDate, endDate, keyword } = req.query;

    const where = {};

    // 1️⃣ 이벤트 타입 필터
    if (actionType) {
      where.action_type = actionType;
    }

    // 2️⃣ 날짜 필터 (⭐ 오늘 안 나오는 문제 해결 핵심)
    if (startDate && endDate) {
      // KST 기준 날짜를 UTC로 변환
      const start = new Date(startDate);
      const end = new Date(endDate);

      // KST → UTC 보정 (9시간 빼기)
      start.setHours(start.getHours() - 9);
      end.setHours(end.getHours() + 14, 59, 59, 999);
      // ↑ (-9 + 23) 효과 = 하루 전체

      where.createdAt = {
        [Op.between]: [start, end],
      };
    }

    // 3️⃣ 설명 키워드 검색
    if (keyword) {
      where.description = {
        [Op.like]: `%${keyword}%`,
      };
    }

    // 4️⃣ 로그 조회
    const logs = await AuditLog.findAll({
      where,
      include: [
        {
          model: User,
          attributes: ["id", "name"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit: 1000, // ⭐ 안전장치 (로그 폭주 방지)
    });

    return res.json({ logs });
  } catch (err) {
    console.error("❌ 감사 로그 조회 오류:", err);
    return res.status(500).json({ error: "감사 로그 조회 실패" });
  }
};

// [추가] 관리자 리포트용 종합 지표 조회
exports.getAdminStats = async (req, res) => {
  try {
    // 1️⃣ 결석 위험군 (전체 과목 누적 결석 상위 5명)
    const topAbsents = await AttendanceRecord.findAll({
      attributes: [
        'student_id',
        [sequelize.fn('COUNT', sequelize.col('AttendanceRecord.id')), 'count']
      ],
      where: { status: 3 }, // 결석
      include: [{ model: User, attributes: ['name', 'user_id'] }],
      group: ['student_id', 'User.id'],
      order: [[sequelize.literal('count'), 'DESC']],
      limit: 5,
      raw: true, nest: true
    });

    // 2️⃣ 지각 주의군 (전체 과목 누적 지각 상위 5명)
    const topTardies = await AttendanceRecord.findAll({
      attributes: [
        'student_id',
        [sequelize.fn('COUNT', sequelize.col('AttendanceRecord.id')), 'count']
      ],
      where: { status: 2 }, // 지각(2)인 기록만 필터링
  include: [{ model: User, attributes: ['name', 'user_id'] }],
  group: ['student_id', 'User.id'],
  having: sequelize.literal('count >= 2'), //2번 이상인사람만
  order: [[sequelize.literal('count'), 'DESC']],
  limit: 5,
  raw: true, 
  nest: true
});

    // 3️⃣ 공결 처리 통계 (전체 신청 대비 승인율)
    const excuseStats = await AbsenceRequest.findAll({
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'total'],
        [sequelize.literal(`SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END)`), 'approved']
      ],
      raw: true
    });

    // 4️⃣ 전체 출석률 (실시간 평균)
    const overallAttendance = await AttendanceRecord.findAll({
      attributes: [
        [sequelize.literal(`(SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) * 100.0 / COUNT(*))`), 'rate']
      ],
      raw: true
    });

    return res.json({
      topAbsents,
      topTardies,
      excuseStats: excuseStats[0],
      overallAttendance: parseFloat(overallAttendance[0].rate || 0).toFixed(1)
    });
  } catch (err) {
    console.error("❌ 통계 조회 오류:", err);
    return res.status(500).json({ error: "통계 데이터 조회 실패" });
  }
};

exports.resolveErrorLog = async (req, res) => {
  const { id } = req.params;
  try {
    const log = await AuditLog.findByPk(id);
    if (!log) return res.status(404).json({ error: "해당 로그를 찾을 수 없습니다." });

    // 상태를 '해결됨' 타입으로 변경하여 대시보드 리스트에서 제외시킴
    log.action_type = "SYSTEM_ERROR_RESOLVED";
    log.description = "[해결완료] " + log.description;
    await log.save();

    return res.json({ message: "해결 처리되었습니다." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "처리 중 오류 발생" });
  }
};

