/**
 * Integration Test: Auth & Teacher Portal Flow
 * Validates:
 * 1. Health check & proxy server readiness
 * 2. Auth endpoints (/api/auth/me, demo tokens)
 * 3. Teacher resources listing & creation
 * 4. Teacher courses & enrollment
 * 5. Student lessons listing
 * 6. Lesson schema compatibility
 */

const assert = require("assert");
const http = require("http");
const { dispatchExpress } = require("./_inprocessHttp.cjs");

console.log("=== Testing Auth & Teacher Portal Foundation ===\n");

let BASE_URL = process.env.BASE_URL || "";
let inProcessApp = null;

function request(reqPath, options = {}) {
  if (inProcessApp) {
    return dispatchExpress(inProcessApp, reqPath, options);
  }
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, BASE_URL);
    const reqOptions = {
      method: options.method || "GET",
      headers: options.headers || {},
    };

    const req = http.request(url, reqOptions, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, data: json });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on("error", reject);
    if (options.body) {
      req.write(typeof options.body === "string" ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function run() {
  let passed = 0;
  let total = 0;

  try {
    if (!BASE_URL) {
      process.env.NODE_ENV = process.env.NODE_ENV || "test";
      process.env.DISABLE_REMOTE_DB = "true";
      const { app } = require("../proxy-server/proxy");
      inProcessApp = app;
    }
    // 1. Health Check
    total++;
    const health = await request("/api/health");
    console.log(`[1] Proxy Health: HTTP ${health.status}`, health.data?.provider || "");
    assert.strictEqual(health.status, 200);
    passed++;

    // 2. Auth /me with demo token
    total++;
    const meRes = await request("/api/auth/me", {
      headers: { Authorization: "Bearer student_demo_token" },
    });
    console.log(`[2] Student Auth Check: HTTP ${meRes.status}`, meRes.data?.role);
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.data.role, "student");
    passed++;

    // 3. Teacher Auth Check
    total++;
    const teacherMeRes = await request("/api/auth/me", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    console.log(`[3] Teacher Auth Check: HTTP ${teacherMeRes.status}`, teacherMeRes.data?.role);
    assert.strictEqual(teacherMeRes.status, 200);
    assert.strictEqual(teacherMeRes.data.role, "teacher");
    passed++;

    // 4. Teacher Courses Check
    total++;
    const teacherCourses = await request("/api/teacher/courses", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    console.log(`[4] Teacher Courses: HTTP ${teacherCourses.status}, count: ${teacherCourses.data?.courses?.length ?? 0}`);
    assert.strictEqual(teacherCourses.status, 200);
    assert(Array.isArray(teacherCourses.data?.courses));
    passed++;

    // 5. Teacher Resources Check
    total++;
    const teacherResources = await request("/api/teacher/resources", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    console.log(`[5] Teacher Resources: HTTP ${teacherResources.status}, count: ${teacherResources.data?.resources?.length ?? 0}`);
    assert.strictEqual(teacherResources.status, 200);
    assert(Array.isArray(teacherResources.data?.resources));
    passed++;

    // 6. Teacher Students Check
    total++;
    const teacherStudents = await request("/api/teacher/students", {
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    console.log(`[6] Teacher Students Roster: HTTP ${teacherStudents.status}, count: ${teacherStudents.data?.students?.length ?? 0}`);
    assert.strictEqual(teacherStudents.status, 200);
    assert(Array.isArray(teacherStudents.data?.students));
    passed++;

    // 7. Student Lessons Check
    total++;
    const studentLessons = await request("/api/student/lessons", {
      headers: { Authorization: "Bearer student_demo_token" },
    });
    console.log(`[7] Student Lessons: HTTP ${studentLessons.status}, count: ${studentLessons.data?.lessons?.length ?? 0}`);
    assert.strictEqual(studentLessons.status, 200);
    assert(Array.isArray(studentLessons.data?.lessons));
    passed++;

    // 8. Create a new Course as Teacher
    total++;
    const newCourseRes = await request("/api/teacher/courses", {
      method: "POST",
      headers: {
        Authorization: "Bearer teacher_demo_token",
        "Content-Type": "application/json",
      },
      body: {
        title: "Mathematics Mastery: Fractions & Shapes",
        subject: "Mathematics",
        grade: 3,
        classSection: "3B",
        description: "Visual fractions and shapes for Class 3.",
      },
    });
    console.log(`[8] Create Course: HTTP ${newCourseRes.status}`, newCourseRes.data?.course?.id);
    assert.strictEqual(newCourseRes.status, 201);
    assert(newCourseRes.data?.course?.id);
    passed++;

    const courseId = newCourseRes.data.course.id;

    // 9. Save and Publish a Lesson for this Course
    total++;
    const newLessonRes = await request("/api/teacher/lessons", {
      method: "POST",
      headers: {
        Authorization: "Bearer teacher_demo_token",
        "Content-Type": "application/json",
      },
      body: {
        courseId,
        title: "Understanding Halves and Quarters",
        subject: "Mathematics",
        topic: "Fractions & Parts",
        grade: 3,
        teacherName: "Priya Sharma",
        learningObjectives: ["Identify 1/2 and 1/4", "Divide shapes equally"],
        summary: "Visual guide to fractions with pizza and chocolate slice analogies.",
        lessonPlan: {
          title: "Understanding Halves and Quarters",
          intro: {
            teacherSpoken: "Welcome! Today we will slice a delicious imaginary pizza into equal parts!",
            whiteboardText: "Fractions: Parts of a Whole\nHalves (1/2) and Quarters (1/4)",
            emotion: "warm",
          },
          segments: [
            {
              heading: "What is One Half?",
              teacherSpoken: "When we divide one whole roti or pizza into two exactly equal parts, each part is one half!",
              whiteboardText: "1 Whole = 2 Halves (1/2 + 1/2 = 1)",
            },
          ],
          doubtSolution: {
            teacherSpoken: "If the pieces are not equal, they are not true halves. Equal size is the secret!",
            whiteboardText: "Rule: Fractions MUST have equal parts!",
          },
          recap: {
            teacherSpoken: "Two halves make a whole, and four quarters make a whole!",
            whiteboardText: "1/2 = Two equal parts\n1/4 = Four equal parts",
          },
          quiz: [
            {
              question: "If you cut an apple into two equal pieces, what is one piece called?",
              options: ["One half", "One quarter", "One whole", "Zero"],
              correctIndex: 0,
              explanation: "Cutting into two equal parts creates two halves.",
            },
          ],
          goodbye: {
            teacherSpoken: "Well done math stars! See you in our next class!",
            whiteboardText: "Great job today!",
          },
        },
      },
    });
    console.log(`[9] Save Lesson: HTTP ${newLessonRes.status}`, newLessonRes.data?.lesson?.id);
    assert.strictEqual(newLessonRes.status, 201);
    assert(newLessonRes.data?.lesson?.id);
    passed++;

    const lessonId = newLessonRes.data.lesson.id;

    // 10. Publish the Lesson
    total++;
    const pubRes = await request(`/api/teacher/lessons/${lessonId}/publish`, {
      method: "POST",
      headers: { Authorization: "Bearer teacher_demo_token" },
    });
    console.log(`[10] Publish Lesson: HTTP ${pubRes.status}`, pubRes.data?.lesson?.is_published);
    assert.strictEqual(pubRes.status, 200);
    assert.strictEqual(pubRes.data.lesson.is_published, true);
    passed++;

    // 11. Student sees the newly published lesson
    total++;
    const studentLessonsUpdated = await request("/api/student/lessons", {
      headers: { Authorization: "Bearer student_demo_token" },
    });
    console.log(`[11] Updated Student Lessons count: ${studentLessonsUpdated.data?.lessons?.length}`);
    assert.strictEqual(studentLessonsUpdated.status, 200);
    const found = studentLessonsUpdated.data.lessons.some(l => l.id === lessonId);
    assert.strictEqual(found, true, "Student must see the newly published teacher lesson!");
    passed++;

    console.log(`\n🎉 All integration checks passed: ${passed}/${total}`);
  } catch (err) {
    console.error("Test failed:", err.message);
    process.exit(1);
  }
}

run();
