const {
  Vote,
  VoteOption,
  VoteRecord,
  StudentCourse
} = require("../models");

/*
  교수: 투표 생성
*/
exports.createVote = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { title, description, options } = req.body;

    if (!title || !Array.isArray(options) || options.length < 2) {
      return res.status(400).json({ error: "제목과 최소 2개 선택지 필요" });
    }

    const vote = await Vote.create({
      title,
      description,
      course_id: courseId,
      status: "open"
    });

    for (const opt of options) {
      await VoteOption.create({
        vote_id: vote.id,
        text: opt
      });
    }

    // 🔔 학생 알림 (지금은 콘솔)
    const students = await StudentCourse.findAll({
      where: { course_id: courseId },
      raw: true
    });

    console.log(
      "📢 투표 생성 알림 대상:",
      students.map(s => s.student_id)
    );

    res.json({ message: "투표 생성 완료", voteId: vote.id });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "투표 생성 실패" });
  }
};

/*
  교수: 투표 마감
*/
exports.closeVote = async (req, res) => {
  try {
    const { voteId } = req.params;
    const vote = await Vote.findByPk(voteId);

    if (!vote) return res.status(404).json({ error: "투표 없음" });

    vote.status = "closed";
    await vote.save();

    console.log("📢 투표 마감 알림 발송");

    res.json({ message: "투표 마감 완료" });
  } catch (err) {
    res.status(500).json({ error: "마감 실패" });
  }
};

/*
  공통: 투표 상세 + 결과
*/
exports.getVoteDetail = async (req, res) => {
  try {
    const { voteId } = req.params;

    const vote = await Vote.findByPk(voteId, {
      include: VoteOption
    });

    if (!vote) return res.status(404).json({ error: "투표 없음" });

    let result = null;

    if (vote.status === "closed") {
      result = {};
      for (const opt of vote.VoteOptions) {
        result[opt.text] = await VoteRecord.count({
          where: { option_id: opt.id }
        });
      }
    }

    res.json({ vote, result });
  } catch (err) {
    res.status(500).json({ error: "조회 실패" });
  }
};

/*
  공통: 과목별 투표 목록
*/
exports.listVotesByCourse = async (req, res) => {
  const { courseId } = req.params;
  const votes = await Vote.findAll({ where: { course_id: courseId } });
  res.json({ votes });
};

/*
  학생: 투표
*/
exports.submitVote = async (req, res) => {
  try {
    const { voteId } = req.params;
    const { option_id, student_id } = req.body;

    const vote = await Vote.findByPk(voteId);
    if (!vote || vote.status !== "open") {
      return res.status(400).json({ error: "투표 불가" });
    }

    const exists = await VoteRecord.findOne({
      where: { vote_id: voteId, student_id }
    });
    if (exists) {
      return res.status(400).json({ error: "이미 투표함" });
    }

    await VoteRecord.create({ vote_id: voteId, option_id, student_id });

    res.json({ message: "투표 완료" });
  } catch (err) {
    res.status(500).json({ error: "투표 실패" });
  }
};