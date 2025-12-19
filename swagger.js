const swaggerAutogen = require('swagger-autogen')();

const doc = {
  info: {
    title: '출석 관리 시스템 API',
    description: '관리자, 교수, 학생 기능을 포함한 모든 API 명세서입니다.',
  },
  host: 'localhost:3000',
  basePath: '/',
  schemes: ['http'],
  definitions: {
    User: {
      user_id: "2025001",
      name: "홍길동",
      role: "student"
    }
  }
};

const outputFile = './swagger-output.json'; 
const endpointsFiles = ['./server.js']; // server.js에 연결된 모든 라우터를 분석합니다.

// 파일 생성 실행
swaggerAutogen(outputFile, endpointsFiles, doc).then(() => {
    console.log("✅ swagger-output.json 파일이 성공적으로 생성되었습니다.");
    process.exit(); // 생성이 완료되면 프로그램을 종료합니다.
});