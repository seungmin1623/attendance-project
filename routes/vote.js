const express = require("express");
const router = express.Router();
// Import models correctly from the db object
const db = require("../models");
const { Vote, VoteResponse, StudentCourse, Notification, Course, sequelize } = db;
const checkInstructor = require("../middlewares/checkInstructor");
const checkStudent = require("../middlewares/checkStudent");

// [교수] 1. 투표 생성 (선택지 포함) 및 알림 발송
router.post("/create/:courseId", checkInstructor, async (req, res) => {
    // #swagger.tags = ['Vote - 투표 및 보강 관리']
    // #swagger.summary = '새로운 투표 생성 및 알림 발송'
    // #swagger.description = '교수가 특정 과목에 대해 보강/공강 등의 투표를 생성하고 수강생들에게 알림을 보냅니다.'
    /* #swagger.parameters['courseId'] = { description: '과목 ID' } */
    /* #swagger.parameters['obj'] = {
        in: 'body',
        description: '투표 정보',
        schema: { $title: '12월 20일 보강 투표', $content: '보강 가능 시간을 선택해주세요.', $options: ['1교시', '2교시', '3교시'] }
    } */
    const { courseId } = req.params;
    const { title, content, options } = req.body;

    try {
        const course = await Course.findByPk(courseId); 
        if (!course) throw new Error("과목 정보를 찾을 수 없습니다.");

        const vote = await Vote.create({
            course_id: courseId,
            title,
            content,
            result_data: JSON.stringify({ options, results: {} }), 
            status: 'open'
        });

        const enrolls = await StudentCourse.findAll({ where: { course_id: courseId } });
        
        if (enrolls.length > 0) {
            const notis = enrolls.map(e => ({
                user_id: e.student_id,
                title: `[${course.name}] 🗳️ 투표 요청: ${title}`,
                message: "새로운 보강/공강 투표가 등록되었습니다.",
                type: "vote", 
                link_url: JSON.stringify({ kind: "vote", voteId: vote.id }),
                is_read: false
            }));
            await Notification.bulkCreate(notis);
        }
        res.json({ success: true, message: "투표 생성 및 알림 발송 성공" });
    } catch (err) {
        console.error("🔥 생성 에러:", err);
        res.status(500).json({ success: false, error: "생성 실패" });
    }
});

// [학생/교수 공용] 2. 상세 정보 및 결과 조회 (중복 제거 및 통합)
router.get("/detail/:voteId", async (req, res) => {
    // #swagger.tags = ['Vote - 투표 및 보강 관리']
    // #swagger.summary = '투표 상세 정보 및 결과 조회'
    // #swagger.description = '투표의 내용, 과목명, 현재 참여 현황 및 본인의 투표 여부를 조회합니다.'
    /* #swagger.parameters['voteId'] = { description: '투표 ID' } */
    try {
        const { voteId } = req.params;
        const vote = await Vote.findByPk(voteId, {
            include: [{ model: Course, attributes: ['name'] }]
        });
        
        if (!vote) return res.status(404).json({ success: false, error: "투표 없음" });

        let myResponse = null;
        if (req.session && req.session.user) {
            myResponse = await VoteResponse.findOne({
                where: { vote_id: vote.id, student_id: req.session.user.id }
            });
        }

        const counts = await VoteResponse.findAll({
            where: { vote_id: vote.id },
            attributes: ['choice', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
            group: ['choice'],
            raw: true
        });

        res.json({ success: true, vote, myResponse, counts });
    } catch (err) {
        console.error("🔥 상세조회 에러:", err);
        res.status(500).json({ success: false, error: "조회 실패" });
    }
});

// [교수] 3. 투표 마감
router.post("/close/:voteId", checkInstructor, async (req, res) => {
    // #swagger.tags = ['Vote - 투표 및 보강 관리']
    // #swagger.summary = '투표 마감 처리'
    // #swagger.description = '진행 중인 투표를 마감 상태로 변경하고 최종 결과를 학생들에게 알림으로 전송합니다.'
    /* #swagger.parameters['voteId'] = { description: '마감할 투표 ID' } */
    try {
        const vote = await Vote.findByPk(req.params.voteId);
        if (!vote) return res.status(404).json({ success: false, error: "투표 없음" });
        
        vote.status = 'closed';
        await vote.save();

        const results = await VoteResponse.findAll({
            where: { vote_id: vote.id },
            attributes: ['choice', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
            group: ['choice'],
            raw: true
        });

        const resultStr = results.map(r => `${r.choice}(${r.count}표)`).join(", ");
        const enrolls = await StudentCourse.findAll({ where: { course_id: vote.course_id } });
        
        await Notification.bulkCreate(enrolls.map(e => ({
            user_id: e.student_id,
            title: `🏁 [결과공지] ${vote.title}`,
            message: `투표 마감! 결과: ${resultStr || '참여자 없음'}`,
            type: "vote",
            link_url: JSON.stringify({ kind: "vote", voteId: vote.id }),
            is_read: false
        })));

        res.json({ success: true, message: "마감 완료 및 결과 전송됨" });
    } catch (err) {
        res.status(500).json({ success: false, error: "마감 처리 실패" });
    }
});

// [교수] 4. 목록 조회
router.get("/list/:courseId", checkInstructor, async (req, res) => {
    // #swagger.tags = ['Vote - 투표 및 보강 관리']
    // #swagger.summary = '과목별 투표 목록 조회'
    // #swagger.description = '특정 과목에 생성된 모든 투표 리스트와 각 투표의 현재 득표 현황을 조회합니다.'
    /* #swagger.parameters['courseId'] = { description: '조회할 과목 ID' } */
    try {
        const votes = await Vote.findAll({ 
            where: { course_id: req.params.courseId },
            order: [['createdAt', 'DESC']]
        });
        
        const votesWithCounts = await Promise.all(votes.map(async (v) => {
            const counts = await VoteResponse.findAll({
                where: { vote_id: v.id },
                attributes: ['choice', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
                group: ['choice'],
                raw: true
            });
            return { ...v.toJSON(), counts };
        }));

        res.json({ success: true, votes: votesWithCounts });
    } catch (err) {
        res.status(500).json({ success: false, error: "목록 로드 실패" });
    }
});

// [학생] 5. 제출
router.post("/submit/:voteId", checkStudent, async (req, res) => {
    // #swagger.tags = ['Vote - 투표 및 보강 관리']
    // #swagger.summary = '투표 응답 제출'
    // #swagger.description = '학생이 특정 투표 항목에 대해 자신의 선택을 제출합니다.'
    /* #swagger.parameters['voteId'] = { description: '투표 ID' } */
    /* #swagger.parameters['obj'] = {
        in: 'body',
        description: '학생의 선택지',
        schema: { $choice: '1교시' }
    } */
    try {
        await VoteResponse.create({
            vote_id: req.params.voteId,
            student_id: req.session.user.id,
            choice: req.body.choice
        });
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false });
    }
});

module.exports = router;