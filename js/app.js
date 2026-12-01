// إدارة البيانات في LocalStorage
const STORAGE_KEYS = {
  QUESTIONS: 'mostakshif_questions_v2',
  STUDENTS_LOGS: 'mostakshif_student_logs_v2',
  EXAM_RESULTS: 'mostakshif_exam_results_v2',
  COURSES: 'mostakshif_courses_v2',
  AUTHORIZED_STUDENTS: 'mostakshif_authorized_students_v1'
};

// كود دخول المعلم (الأستاذ)
const TEACHER_PIN = "2026";

// تهيئة البيانات الافتراضية
function initStorage() {
  if (!localStorage.getItem(STORAGE_KEYS.QUESTIONS)) {
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(DEFAULT_QUESTIONS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.STUDENTS_LOGS)) {
    localStorage.setItem(STORAGE_KEYS.STUDENTS_LOGS, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.AUTHORIZED_STUDENTS)) localStorage.setItem(STORAGE_KEYS.AUTHORIZED_STUDENTS, JSON.stringify([]));
  if (!localStorage.getItem(STORAGE_KEYS.EXAM_RESULTS)) {
    localStorage.setItem(STORAGE_KEYS.EXAM_RESULTS, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.COURSES)) {
    const defaultCourses = [
      { id: 1, title: "مراجعة ليلة الامتحان - جغرافيا العالم", desc: "شرح التضاريس والأقاليم المناخية والسلالات البشرية مع الخرائط.", status: "متاح مجاناً" },
      { id: 2, title: "ملخص تاريخ مصر الحديث والمعاصر", desc: "من الحملة الفرنسية ومحمد علي وحتى ثورة 30 يونيو.", status: "متاح مجاناً" },
      { id: 3, title: "ورشة تدريب الخرائط الصماء", desc: "أهم 50 نقطة متوقعة في خريطة امتحان الصف الثالث الإعدادي.", status: "دورة مكثفة" }
    ];
    localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(defaultCourses));
  }
}

initStorage();
(function migrateCourseGrades(){
  const courses = JSON.parse(localStorage.getItem(STORAGE_KEYS.COURSES) || '[]');
  let changed = false;
  courses.forEach(course => { if (!course.grade) { course.grade = 'الصف الثالث الإعدادي'; changed = true; } });
  if (changed) localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(courses));
})();
// الأسئلة القديمة الموجودة في المشروع تخص الصف الثالث الإعدادي، لذلك نثبت صفها دون حذف أي بيانات.
(function migrateQuestionGrades(){
  const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS) || '[]');
  let changed = false;
  list.forEach(q => { if (!q.grade) { q.grade = 'الصف الثالث الإعدادي'; changed = true; } });
  if (changed) localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(list));
})();

// حالة الجلسة الحالية
let currentUser = null; // { role: 'student' | 'teacher', name, phone, loginTime }
let currentExam = {
  questions: [],
  currentIndex: 0,
  userAnswers: {},
  isPressureMode: false,
  timerInterval: null,
  secondsLeft: 0,
  title: ""
};

// التبديل بين تبويب الطالب والمعلم في شاشة الدخول
function switchLoginTab(tab) {
  document.getElementById('tab-student').classList.toggle('active', tab === 'student');
  document.getElementById('tab-teacher').classList.toggle('active', tab === 'teacher');
  document.getElementById('student-login-form').classList.toggle('hidden', tab !== 'student');
  document.getElementById('teacher-login-form').classList.toggle('hidden', tab !== 'teacher');
}

// تسجيل دخول الطالب بالاسم ورقم الهاتف
function handleStudentLogin(e) {
  e.preventDefault();
  const name = document.getElementById('student-name').value.trim();
  const phone = document.getElementById('student-phone').value.trim();
  const grade = document.getElementById('student-grade').value;

  if (!name || phone.length < 8) {
    alert("يرجى إدخال الاسم ثلاثياً ورقم هاتف صحيح!");
    return;
  }

  const approved = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTHORIZED_STUDENTS) || '[]');
  const normalizeStudentName = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ar-EG');
  const isApproved = approved.some(student => student.grade === grade && normalizeStudentName(student.name) === normalizeStudentName(name));
  if (!isApproved) {
    alert('بيانات الدخول غير صحيحة: الاسم غير مسجل في الصف المختار. راجع المستر للتأكد من تسجيل اسمك والصف الصحيح.');
    return;
  }

  const now = new Date();
  const formattedTime = now.toLocaleDateString('ar-EG') + ' - ' + now.toLocaleTimeString('ar-EG');

  currentUser = {
    role: 'student',
    name,
    phone,
    grade,
    loginTime: formattedTime
  };

  // تسجيل بيانات دخول الطالب فوراً ليراها المستر في الداش بورد
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.STUDENTS_LOGS));
  logs.unshift({
    id: Date.now(),
    name,
    phone,
    grade,
    loginTime: formattedTime,
    status: "متصل / دخل المنصة"
  });
  localStorage.setItem(STORAGE_KEYS.STUDENTS_LOGS, JSON.stringify(logs));

  showView('student-portal');
  updateNavbar();
  renderStudentPortal();
}

// تسجيل دخول المعلم (Dashboard)
function handleTeacherLogin(e) {
  e.preventDefault();
  const pin = document.getElementById('teacher-pin').value.trim();
  if (pin !== TEACHER_PIN) {
    alert("كود المعلم غير صحيح! (الكود الافتراضي للتجربة هو 2026)");
    return;
  }

  currentUser = {
    role: 'teacher',
    name: "الأستاذ / معلم الدراسات الاجتماعية",
    loginTime: new Date().toLocaleTimeString('ar-EG')
  };

  showView('teacher-dashboard');
  updateNavbar();
  renderTeacherDashboard();
}

function logout() {
  clearInterval(currentExam.timerInterval);
  currentUser = null;
  showView('login-view');
  updateNavbar();
}

function showView(viewId) {
  ['login-view', 'student-portal', 'exam-view', 'result-view', 'teacher-dashboard'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(viewId).classList.remove('hidden');
}

function updateNavbar() {
  const userInfoEl = document.getElementById('nav-user-info');
  const logoutBtn = document.getElementById('nav-logout-btn');
  if (!currentUser) {
    userInfoEl.innerHTML = "";
    logoutBtn.classList.add('hidden');
  } else {
    userInfoEl.innerHTML = `<span>أهلاً، <strong>${currentUser.name}</strong></span>`;
    logoutBtn.classList.remove('hidden');
  }
}

// ==========================================
// واجهة الطالب والدورات والامتحانات
// ==========================================
function renderStudentPortal() {
  document.getElementById('welcome-student-title').innerText = `مرحباً بك يا بطل: ${currentUser.name}`;
  document.getElementById('welcome-student-sub').innerText = `رقم الهاتف المسجل: ${currentUser.phone} | ${currentUser.grade}`;

  // الدورات مرتبطة بالصف؛ الدورات القديمة تُنسب للصف الثالث الإعدادي
  const courses = JSON.parse(localStorage.getItem(STORAGE_KEYS.COURSES)).filter(c => (c.grade || 'الصف الثالث الإعدادي') === currentUser.grade);
  const coursesContainer = document.getElementById('student-courses-list');
  coursesContainer.innerHTML = courses.map(c => `
    <div class="card">
      <span class="badge badge-blue">${c.status}</span>
      <h4 style="margin: 10px 0 6px; color: var(--primary);">${c.title}</h4>
      <p style="color: var(--muted); font-size: 0.9rem;">${c.desc}</p>
    </div>
  `).join('');

  // عرض سجل امتحانات الطالب
  const results = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXAM_RESULTS))
    .filter(r => r.phone === currentUser.phone);
  const historyContainer = document.getElementById('student-history-list');
  if (results.length === 0) {
    historyContainer.innerHTML = `<p style="color: var(--muted);">لم تقم بأداء أي امتحان بعد. ابدأ أول اختبار الآن!</p>`;
  } else {
    historyContainer.innerHTML = `
      <div class="table-responsive">
        <table>
          <thead>
            <tr>
              <th>نوع الاختبار</th>
              <th>الدرجة</th>
              <th>النسبة</th>
              <th>التوقيت</th>
            </tr>
          </thead>
          <tbody>
            ${results.map(r => `
              <tr>
                <td>${r.examTitle}</td>
                <td><strong>${r.score} / ${r.total}</strong></td>
                <td><span class="badge ${r.percentage >= 50 ? 'badge-green' : 'badge-red'}">${r.percentage}%</span></td>
                <td>${r.date}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
}

// بدء الامتحان (عادي أو تحت الضغط)
function startExam(branch, qType, isPressure = false) {
  const allQuestions = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS));
  const selectedGrade = currentUser && currentUser.role === 'student' ? currentUser.grade : 'الصف الثالث الإعدادي';
  let filtered = allQuestions.filter(q => !q.grade || q.grade === selectedGrade);

  if (branch !== 'all') {
    filtered = filtered.filter(q => q.branch === branch);
  }
  if (qType !== 'all') {
    filtered = filtered.filter(q => q.type === qType);
  }

  if (filtered.length === 0) {
    alert("لا توجد أسئلة متاحة في هذا التصنيف حالياً.");
    return;
  }

  // خلط الأسئلة عشوائياً
  filtered = [...filtered].sort(() => Math.random() - 0.5);

  let title = isPressure ? "🔥 تحدي تحت الضغط (سباق الزمن)" : "اختبار منهج " + selectedGrade;
  if (branch === 'geography') title += " - جغرافيا";
  if (branch === 'history') title += " - تاريخ";

  currentExam = {
    questions: filtered,
    currentIndex: 0,
    userAnswers: {},
    isPressureMode: isPressure,
    timerInterval: null,
    secondsLeft: isPressure ? filtered.length * 20 : 0, // 20 ثانية فقط لكل سؤال تحت الضغط!
    title
  };

  showView('exam-view');
  document.getElementById('exam-title-header').innerText = title;

  const timerBox = document.getElementById('pressure-timer-box');
  if (isPressure) {
    timerBox.classList.remove('hidden');
    updateTimerDisplay();
    currentExam.timerInterval = setInterval(() => {
      currentExam.secondsLeft--;
      updateTimerDisplay();
      if (currentExam.secondsLeft <= 0) {
        clearInterval(currentExam.timerInterval);
        alert("⏰ انتهى الوقت! سيتم تسليم إجاباتك تلقائياً.");
        finishExam();
      }
    }, 1000);
  } else {
    timerBox.classList.add('hidden');
  }

  renderCurrentQuestion();
}

function updateTimerDisplay() {
  const mins = Math.floor(currentExam.secondsLeft / 60);
  const secs = currentExam.secondsLeft % 60;
  document.getElementById('timer-countdown').innerText =
    `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderCurrentQuestion() {
  const q = currentExam.questions[currentExam.currentIndex];
  const total = currentExam.questions.length;
  document.getElementById('question-counter').innerText = `السؤال ${currentExam.currentIndex + 1} من ${total}`;
  document.getElementById('question-branch-badge').innerText = q.branch === 'geography' ? '🌍 جغرافيا' : '📜 تاريخ';
  document.getElementById('question-text').innerText = q.question;

  // عرض خريطة توضيحية إذا كان السؤال خريطة
  const mapBox = document.getElementById('question-map-box');
  if (q.type === 'map') {
    mapBox.classList.remove('hidden');
  } else {
    mapBox.classList.add('hidden');
  }

  const answerArea = document.getElementById('answer-input-area');
  const savedAnswer = currentExam.userAnswers[q.id] || "";

  if (q.type === 'mcq' || q.type === 'map') {
    answerArea.innerHTML = q.options.map(opt => `
      <button type="button" class="option-item ${savedAnswer === opt ? 'selected' : ''}" onclick="selectOption(${q.id}, '${opt.replace(/'/g, "\'")}')">
        ${opt}
      </button>
    `).join('');
  } else {
    answerArea.innerHTML = `
      <textarea id="text-answer-input" rows="3" class="form-control" placeholder="اكتب إجابتك النموذجية هنا..." oninput="saveTextAnswer(${q.id}, this.value)">${savedAnswer}</textarea>
    `;
  }

  document.getElementById('prev-q-btn').disabled = currentExam.currentIndex === 0;
  const isLast = currentExam.currentIndex === total - 1;
  document.getElementById('next-q-btn').classList.toggle('hidden', isLast);
  document.getElementById('finish-exam-btn').classList.toggle('hidden', !isLast);
}

function selectOption(qId, value) {
  currentExam.userAnswers[qId] = value;
  renderCurrentQuestion();
}

function saveTextAnswer(qId, value) {
  currentExam.userAnswers[qId] = value;
}

function nextQuestion() {
  if (currentExam.currentIndex < currentExam.questions.length - 1) {
    currentExam.currentIndex++;
    renderCurrentQuestion();
  }
}

function prevQuestion() {
  if (currentExam.currentIndex > 0) {
    currentExam.currentIndex--;
    renderCurrentQuestion();
  }
}

function finishExam() {
  clearInterval(currentExam.timerInterval);
  let score = 0;
  const reviewList = [];

  currentExam.questions.forEach(q => {
    const userAns = (currentExam.userAnswers[q.id] || "").trim();
    let isCorrect = false;

    if (q.type === 'mcq' || q.type === 'map') {
      isCorrect = userAns === q.answer;
    } else {
      // تصحيح ذكي بالكلمات المفتاحية للأسئلة المقالية وأكمل
      const keywords = q.keywords || [q.answer];
      isCorrect = userAns.length > 1 && keywords.some(kw => userAns.includes(kw));
    }

    if (isCorrect) score++;
    reviewList.push({
      question: q.question,
      userAns: userAns || "لم يتم الإجابة",
      correctAns: q.answer,
      explanation: q.explanation,
      isCorrect
    });
  });

  const total = currentExam.questions.length;
  const percentage = Math.round((score / total) * 100);
  const nowStr = new Date().toLocaleDateString('ar-EG') + ' ' + new Date().toLocaleTimeString('ar-EG');

  // حفظ النتيجة في سجل النتائج ليراها الطالب والمعلم
  const results = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXAM_RESULTS));
  results.unshift({
    id: Date.now(),
    studentName: currentUser.name,
    phone: currentUser.phone,
    grade: currentUser.grade,
    examTitle: currentExam.title,
    score,
    total,
    percentage,
    date: nowStr
  });
  localStorage.setItem(STORAGE_KEYS.EXAM_RESULTS, JSON.stringify(results));

  // عرض النتيجة والتصحيح
  showView('result-view');
  document.getElementById('final-score-text').innerText = `${score} من ${total} (${percentage}%)`;
  document.getElementById('final-grade-badge').innerText =
    percentage >= 85 ? "ممتاز يا بطل! مستوى أوائل الجمهورية 🏆" :
    percentage >= 65 ? "جيد جداً! استمر في المراجعة 👍" :
    "تحتاج لمراجعة الدروس مرة أخرى 💪";

  document.getElementById('exam-review-container').innerHTML = reviewList.map((item, idx) => `
    <div class="review-box ${item.isCorrect ? 'correct' : ''}">
      <div style="font-weight: 800; margin-bottom: 6px;">
        ${item.isCorrect ? '✅' : '❌'} السؤال ${idx + 1}: ${item.question}
      </div>
      <div><strong>إجابتك:</strong> ${item.userAns}</div>
      ${!item.isCorrect ? `<div style="color: var(--success); margin-top: 4px;"><strong>الإجابة الصحيحة:</strong> ${item.correctAns}</div>` : ''}
      <div style="color: var(--primary); font-size: 0.9rem; margin-top: 6px;">💡 <strong>التوضيح:</strong> ${item.explanation}</div>
    </div>
  `).join('');
}

// ==========================================
// لوحة تحكم المعلم (Teacher Dashboard)
// ==========================================
function renderTeacherDashboard() {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEYS.STUDENTS_LOGS));
  const results = JSON.parse(localStorage.getItem(STORAGE_KEYS.EXAM_RESULTS));
  const allQuestions = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS));
  const selectedGrade = document.getElementById('dashboard-grade-filter')?.value || 'all';
  const matchesGrade = item => selectedGrade === 'all' || (item.grade || 'الصف الثالث الإعدادي') === selectedGrade;
  const visibleLogs = logs.filter(matchesGrade), visibleResults = results.filter(matchesGrade);
  const questions = allQuestions.filter(matchesGrade);

  document.getElementById('stat-total-logins').innerText = visibleLogs.length;
  document.getElementById('stat-total-exams').innerText = visibleResults.length;
  document.getElementById('stat-total-questions').innerText = questions.length;

  // 1. جدول حضور وتسجيل دخول الطلاب
  const logsTbody = document.getElementById('teacher-logs-tbody');
  if (visibleLogs.length === 0) {
    logsTbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">لا يوجد طلاب سجلوا الدخول حتى الآن</td></tr>`;
  } else {
    logsTbody.innerHTML = visibleLogs.map((l, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${l.name}</strong></td>
        <td dir="ltr" style="text-align:right;">${l.phone}</td>
        <td>${l.grade || 'الصف الثالث الإعدادي'}</td>
        <td><span class="badge badge-blue">${l.loginTime}</span></td><td><button class="btn btn-danger" onclick="deleteRecord(&quot;logs&quot;, ${l.id})">حذف</button></td>
      </tr>
    `).join('');
  }

  // 2. جدول نتائج ودرجات الطلاب
  const resultsTbody = document.getElementById('teacher-results-tbody');
  if (visibleResults.length === 0) {
    resultsTbody.innerHTML = `<tr><td colspan="7" style="text-align:center;">لم يتم أداء أي امتحانات بعد</td></tr>`;
  } else {
    resultsTbody.innerHTML = visibleResults.map(r => `
      <tr>
        <td><strong>${r.studentName}</strong></td>
        <td>${r.phone}</td>
        <td>${r.examTitle}</td>
        <td><strong>${r.score} / ${r.total}</strong></td>
        <td><span class="badge ${r.percentage >= 50 ? 'badge-green' : 'badge-red'}">${r.percentage}%</span></td>
        <td>${r.date}</td><td><button class="btn btn-danger" onclick="deleteRecord(&quot;results&quot;, ${r.id})">حذف</button></td>
      </tr>
    `).join('');
  }

  // 3. جدول بنك الأسئلة (إضافة / حذف)
  const qTbody = document.getElementById('teacher-questions-tbody');
  qTbody.innerHTML = questions.map((q, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>${q.grade || 'الصف الثالث الإعدادي'}</td>
      <td><span class="badge ${q.branch === 'geography' ? 'badge-blue' : 'badge-gold'}">${q.branch === 'geography' ? 'جغرافيا' : 'تاريخ'}</span></td>
      <td>${q.question}</td>
      <td><strong>${q.answer}</strong></td>
      <td>
        <button class="btn btn-danger" style="padding: 6px 12px; font-size: 0.85rem;" onclick="deleteQuestion(${q.id})">حذف 🗑️</button>
      </td>
    </tr>
  `).join('');

  const roster = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTHORIZED_STUDENTS) || '[]');
  const visibleRoster = roster.filter(matchesGrade);
  const rosterBody = document.getElementById('authorized-students-tbody');
  if (rosterBody) rosterBody.innerHTML = visibleRoster.length ? visibleRoster.map((student, idx) => `<tr><td>${idx+1}</td><td><strong>${student.name}</strong></td><td>${student.grade}</td><td><button class="btn btn-danger" onclick="deleteAuthorizedStudent(${student.id})">حذف</button></td></tr>`).join('') : '<tr><td colspan="4" style="text-align:center">لا يوجد طلاب معتمدون لهذا الاختيار.</td></tr>';
}

function addNewQuestion(e) {
  e.preventDefault();
  const branch = document.getElementById('new-q-branch').value;
  const grade = document.getElementById('dashboard-grade-filter')?.value;
  const type = document.getElementById('new-q-type').value;
  const question = document.getElementById('new-q-text').value.trim();
  const opt1 = document.getElementById('new-q-opt1').value.trim();
  const opt2 = document.getElementById('new-q-opt2').value.trim();
  const opt3 = document.getElementById('new-q-opt3').value.trim();
  const opt4 = document.getElementById('new-q-opt4').value.trim();
  const answer = document.getElementById('new-q-answer').value.trim();
  const explanation = document.getElementById('new-q-explanation').value.trim() || "إجابة نموذجية للسؤال.";

  if (!question || !answer) {
    alert("يرجى كتابة نص السؤال والإجابة الصحيحة!");
    return;
  }

  const questions = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS));
  const newQ = {
    id: Date.now(),
    grade: document.getElementById('new-q-grade').value,
    branch,
    type,
    question,
    options: type === 'mcq' ? [opt1, opt2, opt3, opt4].filter(Boolean) : [],
    answer,
    keywords: answer.split(" "),
    explanation
  };

  questions.unshift(newQ);
  localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(questions));
  e.target.reset();
  alert("✅ تم إضافة السؤال بنجاح إلى بنك أسئلة " + newQ.grade + "!");
  renderTeacherDashboard();
}

function deleteQuestion(id) {
  if (!confirm("هل أنت متأكد من حذف هذا السؤال من المنصة؟")) return;
  let questions = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS));
  questions = questions.filter(q => q.id !== id);
  localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify(questions));
  renderTeacherDashboard();
}

function toggleOptionsFields() {
  const type = document.getElementById('new-q-type').value;
  document.getElementById('mcq-options-wrapper').classList.toggle('hidden', type !== 'mcq');
}


function deleteRecord(section, id) {
  if (!confirm('هل تريد حذف هذا السجل؟ لا يمكن التراجع عن الحذف.')) return;
  const key = section === 'logs' ? STORAGE_KEYS.STUDENTS_LOGS : STORAGE_KEYS.EXAM_RESULTS;
  const rows = JSON.parse(localStorage.getItem(key) || '[]').filter(row => row.id !== id);
  localStorage.setItem(key, JSON.stringify(rows)); renderTeacherDashboard();
}
function deleteAllData(section) {
  const config = {logs:[STORAGE_KEYS.STUDENTS_LOGS,'سجل دخول الطلاب'],results:[STORAGE_KEYS.EXAM_RESULTS,'كل نتائج الامتحانات'],questions:[STORAGE_KEYS.QUESTIONS,'بنك الأسئلة']};
  if (!config[section]) return;
  if (!confirm('تحذير: حذف '+config[section][1]+' بالكامل؟ لا يمكن التراجع.')) return;
  localStorage.setItem(config[section][0], JSON.stringify([])); renderTeacherDashboard();
}

// إدارة الطلاب المعتمدين: كل طالب مرتبط بصف محدد
function addAuthorizedStudent(e) {
  e.preventDefault();
  const name = document.getElementById('authorized-student-name').value.trim().replace(/\s+/g, ' ');
  const grade = document.getElementById('authorized-student-grade').value;
  const rows = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTHORIZED_STUDENTS) || '[]');
  const norm = v => String(v || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ar-EG');
  if (rows.some(x => x.grade === grade && norm(x.name) === norm(name))) {
    alert('هذا الطالب مسجل بالفعل في هذا الصف.'); return;
  }
  rows.unshift({id: Date.now() + Math.floor(Math.random()*1000), name, grade, createdAt: new Date().toLocaleDateString('ar-EG')});
  localStorage.setItem(STORAGE_KEYS.AUTHORIZED_STUDENTS, JSON.stringify(rows));
  e.target.reset(); renderTeacherDashboard(); alert('تم تسجيل الطالب في ' + grade + ' بنجاح.');
}
function deleteAuthorizedStudent(id) {
  if (!confirm('هل تريد حذف هذا الطالب من قائمة المسموح لهم بالدخول؟')) return;
  const rows = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUTHORIZED_STUDENTS) || '[]').filter(x => x.id !== id);
  localStorage.setItem(STORAGE_KEYS.AUTHORIZED_STUDENTS, JSON.stringify(rows)); renderTeacherDashboard();
}
function deleteAllAuthorizedStudents() {
  if (!confirm('تأكيد حذف جميع الطلاب المعتمدين؟ لن يستطيع أي طالب الدخول بعد ذلك حتى تسجلوا من جديد.')) return;
  localStorage.setItem(STORAGE_KEYS.AUTHORIZED_STUDENTS, JSON.stringify([])); renderTeacherDashboard();
}

function toggleTheme() {
  const dark = document.body.classList.toggle('dark-theme');
  localStorage.setItem('mostakshif_theme', dark ? 'dark' : 'light');
  const b=document.getElementById('theme-toggle'); if(b)b.textContent=dark?'☀️ الوضع النهاري':'🌙 الوضع الليلي';
}
(function(){if(localStorage.getItem('mostakshif_theme')==='dark'){document.body.classList.add('dark-theme');document.addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('theme-toggle');if(b)b.textContent='☀️ الوضع النهاري';});}})();

// إظهار خيار التثبيت عندما يسمح المتصفح بذلك
let deferredInstallPrompt = null;
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); deferredInstallPrompt = event;
  const button = document.getElementById('install-app-btn'); if (button) button.classList.remove('hidden');
});
async function installPlatformApp() {
  if (!deferredInstallPrompt) {
    alert('لو زر التثبيت غير متاح: افتح المنصة على Chrome أو Edge من localhost أو HTTPS، ثم من قائمة المتصفح اختر تثبيت التطبيق أو إنشاء اختصار.');
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  const button = document.getElementById('install-app-btn'); if (button) button.classList.add('hidden');
}
window.addEventListener('appinstalled', () => { const button=document.getElementById('install-app-btn'); if(button) button.classList.add('hidden'); });
