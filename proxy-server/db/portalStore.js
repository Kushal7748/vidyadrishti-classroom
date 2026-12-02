/**
 * Vidhyadhirsti — Portal Store (Resilient Storage Adapter)
 * Wraps Supabase DB operations with an automatic local fallback store
 * when Supabase tables are not yet created in the remote project.
 *
 * Guarantees zero downtime and seamless operation both offline and online.
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const isRemoteDbDisabled =
  process.env.NODE_ENV === 'test' || process.env.DISABLE_REMOTE_DB === 'true';

let supabase = null;
if (supabaseUrl && serviceKey && !isRemoteDbDisabled) {
  try {
    const client = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    fetch(`${supabaseUrl}/rest/v1/`, { headers: { apikey: serviceKey }, signal: ctrl.signal })
      .then((r) => {
        clearTimeout(timer);
        if (r && r.ok) supabase = client;
      })
      .catch(() => {
        clearTimeout(timer);
      });
  } catch (err) {
    console.warn('[PortalStore] Supabase init skipped:', err.message);
  }
}

const SEED_STORE_FILE = path.join(__dirname, 'local_portal_store.json');
const LOCAL_STORE_FILE = process.env.VERCEL
  ? '/tmp/vidyadrishti_portal_store.json'
  : SEED_STORE_FILE;

// In-memory / file-backed fallback state
let store = {
  user_profiles: {},
  teacher_resources: {},
  teacher_courses: {},
  course_enrollments: {},
  published_lessons: {},
  teacher_invitations: {},
  student_reports: {},
  lesson_runs: {},
};

// Load existing local data if present (ephemeral /tmp copy first, else committed seed)
try {
  const sourceFile = fs.existsSync(LOCAL_STORE_FILE)
    ? LOCAL_STORE_FILE
    : SEED_STORE_FILE;
  if (fs.existsSync(sourceFile)) {
    const raw = fs.readFileSync(sourceFile, 'utf-8');
    store = Object.assign(store, JSON.parse(raw));
  }
} catch (e) {
  console.warn('[PortalStore] Could not load local store:', e.message);
}

function persistLocalStore() {
  if (process.env.NODE_ENV === 'test') return;
  try {
    fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (e) {
    console.warn('[PortalStore] Could not persist local store:', e.message);
  }
}

// Seed demo teacher course and demo published lesson so students always have content
if (Object.keys(store.teacher_courses).length === 0) {
  const demoCourseId = 'CRS_DEMO_01';
  store.teacher_courses[demoCourseId] = {
    id: demoCourseId,
    teacher_id: '00000000-0000-4000-8000-000000000002',
    title: 'Class 3 Science: Living Things & Space',
    subject: 'Science',
    grade: 3,
    class_section: '3A',
    description: 'Interactive virtual science curriculum for Class 3.',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const demoLessonId = 'LES_DEMO_01';
  store.published_lessons[demoLessonId] = {
    id: demoLessonId,
    course_id: demoCourseId,
    teacher_id: '00000000-0000-4000-8000-000000000002',
    title: 'Solar System & Earth Wonder',
    subject: 'Science',
    topic: 'The Solar System 🪐',
    grade: 3,
    teacher_name: 'Priya Sharma (NCERT Mentor)',
    learning_objectives: ['Identify 8 planets', 'Understand orbits and gravity', 'Appreciate Earth as living planet'],
    lesson_plan: {
      title: 'The Solar System 🪐',
      intro: [
        "Namaste children! Today we are taking a rocket ship journey into our solar system!",
        "Let's explore our Sun and the 8 planets orbiting it together!",
      ],
      segments: [
        {
          heading: "Our Majestic Sun & Eight Planets",
          sentences: [
            "In the center of our neighborhood sits the Sun! Mercury, Venus, Earth, and Mars are rocky worlds close to home.",
            "Further out, we discover the gas giants Jupiter, Saturn, Uranus, and Neptune dancing in space!",
          ],
          boardPoints: [
            { text: "Sun (Center) -> 8 Major Planets", afterSentence: 0 },
            { text: "Rocky planets: Mercury, Venus, Earth, Mars", afterSentence: 1 },
          ],
          peerQuestion: {
            studentIndex: 0,
            question: "Teacher, why does the Earth look blue from space?",
            answer: ["Because oceans and water cover more than 70% of Earth's surface!"],
          },
          visual: { kind: "spotlight", items: ["Sun ☀️", "Mercury 🪨", "Venus ☁️", "Earth 🌍", "Mars 🔴"], caption: "Solar System visualization" },
        },
        {
          heading: "Why Earth is Special",
          sentences: [
            "Earth is the third planet from the Sun! It has water, fresh air, and life all around us.",
            "The distance from the Sun gives us just the right temperature for plants, animals, and us to thrive.",
          ],
          boardPoints: [
            { text: "Earth: The Blue Planet", afterSentence: 0 },
            { text: "Water, Air & Friendly Temperature", afterSentence: 1 },
          ],
          peerQuestion: {
            studentIndex: 1,
            question: "Teacher, do other planets have trees and water?",
            answer: ["Earth is the only known planet in our solar system with liquid water oceans and living trees!"],
          },
          visual: { kind: "spotlight", items: ["Earth 🌍", "Oceans 🌊", "Atmosphere 🌬️", "Life 🌿"], caption: "Earth's unique conditions" },
        },
      ],
      doubtSolution: {
        spoken: [
          "Aarav asked why planets stay in circle paths around the Sun.",
          "The gravity of the huge Sun pulls on them like an invisible string, keeping them safely in orbit!",
        ],
        boardSteps: [
          "Gravity = Invisible pull of the Sun",
          "Keeps all 8 planets dancing in orbit!",
        ],
      },
      recap: [
        "Remember friends: 8 planets orbit the Sun, and our Earth is a very special home!",
        "Always stay curious and look up at the stars!",
      ],
      quiz: [
        {
          question: "How many planets are there in our solar system?",
          options: ["8", "9", "7", "10"],
          correctIndex: 0,
          explanation: "According to NCERT science, there are 8 official planets orbiting our Sun.",
        },
      ],
      goodbye: "Fantastic learning today! Keep looking at the stars with curiosity. Goodbye!",
    },
    summary: 'A teacher-curated exploration of the solar system with interactive quiz and orbit dynamics.',
    is_published: true,
    published_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  store.course_enrollments['ENR_DEMO_01'] = {
    id: 'ENR_DEMO_01',
    course_id: demoCourseId,
    student_id: '00000000-0000-4000-8000-000000000001',
    enrolled_at: new Date().toISOString(),
  };

  persistLocalStore();
}

function isMissingTableError(err) {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return msg.includes('could not find the table') || msg.includes('relation') || msg.includes('does not exist');
}

const portalStore = {
  getSupabaseClient: () => supabase,

  // ── Courses ──
  async getTeacherCourses(teacherId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_courses')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: false });
        if (!error) return data || [];
        if (!isMissingTableError(error)) console.warn('[PortalStore/getCourses]', error.message);
      } catch { /* fallback to local store */ }
    }
    // Fallback
    return Object.values(store.teacher_courses).filter(c => c.teacher_id === teacherId);
  },

  async getCourseById(courseId, teacherId) {
    if (supabase) {
      try {
        let q = supabase.from('teacher_courses').select('*').eq('id', courseId);
        if (teacherId) q = q.eq('teacher_id', teacherId);
        const { data, error } = await q.maybeSingle();
        if (!error && data) return data;
      } catch { /* fallback to local store */ }
    }
    const c = store.teacher_courses[courseId];
    if (c && (!teacherId || c.teacher_id === teacherId)) return c;
    return null;
  },

  async saveCourse(courseData) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_courses')
          .insert(courseData).select().single();
        if (!error && data) {
          store.teacher_courses[data.id] = data;
          persistLocalStore();
          return data;
        }
      } catch { /* fallback to local store */ }
    }
    store.teacher_courses[courseData.id] = courseData;
    persistLocalStore();
    return courseData;
  },

  // ── Resources ──
  async getTeacherResources(teacherId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_resources')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: false });
        if (!error) return data || [];
      } catch { /* fallback to local store */ }
    }
    return Object.values(store.teacher_resources).filter(r => r.teacher_id === teacherId);
  },

  async getResourceById(resourceId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_resources')
          .select('*').eq('id', resourceId).maybeSingle();
        if (!error && data) return data;
      } catch { /* fallback to local store */ }
    }
    return store.teacher_resources[resourceId] || null;
  },

  async saveResource(resourceData) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_resources')
          .insert(resourceData).select().single();
        if (!error && data) {
          store.teacher_resources[data.id] = data;
          persistLocalStore();
          return data;
        }
      } catch { /* fallback to local store */ }
    }
    store.teacher_resources[resourceData.id] = resourceData;
    persistLocalStore();
    return resourceData;
  },

  async updateResource(resourceId, updates) {
    const updated = { ...updates, updated_at: new Date().toISOString() };
    if (supabase) {
      try {
        const { data, error } = await supabase.from('teacher_resources')
          .update(updated).eq('id', resourceId).select().single();
        if (!error && data) {
          store.teacher_resources[resourceId] = { ...(store.teacher_resources[resourceId] || {}), ...data };
          persistLocalStore();
          return data;
        }
      } catch { /* fallback to local store */ }
    }
    if (store.teacher_resources[resourceId]) {
      store.teacher_resources[resourceId] = { ...store.teacher_resources[resourceId], ...updated };
      persistLocalStore();
      return store.teacher_resources[resourceId];
    }
    return null;
  },

  async deleteResource(resourceId, teacherId) {
    if (supabase) {
      try {
        await supabase.from('teacher_resources').delete().eq('id', resourceId).eq('teacher_id', teacherId);
      } catch { /* fallback to local store */ }
    }
    delete store.teacher_resources[resourceId];
    persistLocalStore();
    return true;
  },

  // ── Published Lessons ──
  async getPublishedLessons(studentGrade, enrolledCourseIds = []) {
    if (supabase) {
      try {
        let query = supabase.from('published_lessons')
          .select('*')
          .eq('is_published', true)
          .order('published_at', { ascending: false });

        if (enrolledCourseIds.length > 0 && studentGrade) {
          query = query.or(`course_id.in.(${enrolledCourseIds.map(id => `"${id}"`).join(',')}),grade.eq.${studentGrade}`);
        } else if (enrolledCourseIds.length > 0) {
          query = query.in('course_id', enrolledCourseIds);
        } else if (studentGrade) {
          query = query.eq('grade', studentGrade);
        }

        const { data, error } = await query.limit(50);
        if (!error && data) return data;
      } catch { /* fallback to local store */ }
    }

    // Fallback
    return Object.values(store.published_lessons).filter(l => {
      if (!l.is_published) return false;
      if (enrolledCourseIds.includes(l.course_id)) return true;
      if (studentGrade && l.grade === parseInt(studentGrade)) return true;
      return true; // show all published demo lessons
    });
  },

  async getTeacherLessons(teacherId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('published_lessons')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: false });
        if (!error) return data || [];
      } catch { /* fallback to local store */ }
    }
    return Object.values(store.published_lessons).filter(l => l.teacher_id === teacherId);
  },

  async getLessonById(lessonId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('published_lessons')
          .select('*').eq('id', lessonId).maybeSingle();
        if (!error && data) return data;
      } catch { /* fallback to local store */ }
    }
    return store.published_lessons[lessonId] || null;
  },

  async saveLesson(lessonData) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('published_lessons')
          .insert(lessonData).select().single();
        if (!error && data) {
          store.published_lessons[data.id] = data;
          persistLocalStore();
          return data;
        }
      } catch { /* fallback to local store */ }
    }
    store.published_lessons[lessonData.id] = lessonData;
    persistLocalStore();
    return lessonData;
  },

  async updateLesson(lessonId, updates) {
    const updated = { ...updates, updated_at: new Date().toISOString() };
    if (supabase) {
      try {
        const { data, error } = await supabase.from('published_lessons')
          .update(updated).eq('id', lessonId).select().single();
        if (!error && data) {
          store.published_lessons[lessonId] = { ...(store.published_lessons[lessonId] || {}), ...data };
          persistLocalStore();
          return data;
        }
      } catch { /* fallback to local store */ }
    }
    if (store.published_lessons[lessonId]) {
      store.published_lessons[lessonId] = { ...store.published_lessons[lessonId], ...updated };
      persistLocalStore();
      return store.published_lessons[lessonId];
    }
    return null;
  },

  async deleteLesson(lessonId, teacherId) {
    if (supabase) {
      try {
        await supabase.from('published_lessons').delete().eq('id', lessonId).eq('teacher_id', teacherId);
      } catch { /* fallback to local store */ }
    }
    delete store.published_lessons[lessonId];
    persistLocalStore();
    return true;
  },

  // ── Enrollments ──
  async getEnrollmentsByCourse(courseId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('course_enrollments')
          .select('student_id, enrolled_at').eq('course_id', courseId);
        if (!error) return data || [];
      } catch { /* fallback to local store */ }
    }
    return Object.values(store.course_enrollments).filter(e => e.course_id === courseId);
  },

  async getEnrollmentsByStudent(studentId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('course_enrollments')
          .select('course_id').eq('student_id', studentId);
        if (!error) return data || [];
      } catch { /* fallback to local store */ }
    }
    return Object.values(store.course_enrollments).filter(e => e.student_id === studentId);
  },

  async enrollStudent(courseId, studentId) {
    const record = {
      id: `ENR_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      course_id: courseId,
      student_id: studentId,
      enrolled_at: new Date().toISOString(),
    };
    if (supabase) {
      try {
        await supabase.from('course_enrollments').upsert(record, { onConflict: 'course_id,student_id' });
      } catch { /* fallback to local store */ }
    }
    store.course_enrollments[`${courseId}_${studentId}`] = record;
    persistLocalStore();
    return record;
  },

  // ── Profiles ──
  async getUserProfile(userId) {
    if (supabase) {
      try {
        const { data, error } = await supabase.from('user_profiles')
          .select('*').eq('id', userId).maybeSingle();
        if (!error && data) return data;
      } catch { /* fallback to local store */ }
    }
    return store.user_profiles[userId] || null;
  },

  async saveUserProfile(profile) {
    if (supabase) {
      try {
        await supabase.from('user_profiles').upsert(profile);
      } catch { /* fallback to local store */ }
    }
    store.user_profiles[profile.id] = profile;
    persistLocalStore();
    return profile;
  },

  // ── Student Performance Reports ──
  async saveStudentReport(report) {
    if (!report || !report.reportId) return null;
    if (!store.student_reports) store.student_reports = {};
    store.student_reports[report.reportId] = report;
    persistLocalStore();
    return report;
  },

  async getStudentReports(learnerId) {
    if (!store.student_reports) return [];
    const list = Object.values(store.student_reports);
    if (!learnerId || learnerId === "all") return list.reverse();
    return list
      .filter((r) => r.student?.learnerId === learnerId || r.student?.name?.toLowerCase() === learnerId.toLowerCase())
      .reverse();
  },

  async getLatestStudentReport(learnerId) {
    const list = await this.getStudentReports(learnerId);
    return list[0] || null;
  },

  // ── Lesson Runs (Resilient offline/memory tracking) ──
  async saveLessonRun(runData) {
    if (supabase) {
      try {
        const { error } = await supabase.from('lesson_runs').insert(runData);
        if (error) console.warn('[PortalStore/saveLessonRun]', error.message);
      } catch (err) {
        console.warn('[PortalStore/saveLessonRun]', err.message);
      }
    }
    if (!store.lesson_runs) store.lesson_runs = {};
    store.lesson_runs[runData.id] = runData;
    persistLocalStore();
    return runData;
  },

  async completeLessonRun(runId, completionRate) {
    const updates = {
      completed_at: new Date().toISOString(),
      completion_rate: Math.min(1, Math.max(0, parseFloat(completionRate) || 0)),
    };
    if (supabase && runId) {
      try {
        await supabase.from('lesson_runs').update(updates).eq('id', runId);
      } catch (err) {
        console.warn('[PortalStore/completeLessonRun]', err.message);
      }
    }
    if (runId && store.lesson_runs?.[runId]) {
      store.lesson_runs[runId] = { ...store.lesson_runs[runId], ...updates };
      persistLocalStore();
      return store.lesson_runs[runId];
    }
    return null;
  },
};

module.exports = { portalStore };
