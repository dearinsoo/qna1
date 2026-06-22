/* ===== Firebase (gna2-b327c) ===== */
const firebaseConfig = {
  apiKey: "AIzaSyAWJmtkdZgHzU4kgmfA8zrNokKyNd8ZckE",
  authDomain: "gna2-b327c.firebaseapp.com",
  databaseURL: "https://gna2-b327c-default-rtdb.firebaseio.com",
  projectId: "gna2-b327c",
  storageBucket: "gna2-b327c.firebasestorage.app",
  messagingSenderId: "893348369523",
  appId: "1:893348369523:web:6d3b8aa1257ddfa5c94606",
  measurementId: "G-19DFX4XTFT"
};

let db;
let loadingTimeoutId = null;

function initFirebase() {
  if (typeof firebase === 'undefined') return false;
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    db = firebase.firestore();
    // 일부 네트워크(학교·회사)에서 WebSocket 차단 시 연결 개선
    db.settings({ experimentalForceLongPolling: true, merge: true });
    return true;
  } catch (e) {
    console.error('Firebase 초기화 실패:', e);
    return false;
  }
}

/* ===== Constants (Firestore 규칙과 동일한 값) ===== */
const NICKNAME_KEY = 'qna_nickname';
const OLD_STORAGE_KEY = 'qna_board_data';
const QUESTIONS_COLLECTION = 'questions';

const LIMITS = {
  author: 20,
  title: 100,
  content: 2000
};

const SUBJECTS = [
  '국어', '수학', '영어', '과학', '사회',
  '역사', '물리', '화학', '생물', '지구과학',
  '음악', '미술', '체육', '정보', '기타'
];

const SUBJECT_COLORS = {
  '국어': '#ef4444', '수학': '#3b82f6', '영어': '#8b5cf6',
  '과학': '#10b981', '사회': '#f59e0b', '역사': '#d97706',
  '물리': '#06b6d4', '화학': '#ec4899', '생물': '#22c55e',
  '지구과학': '#14b8a6', '음악': '#a855f7', '미술': '#f43f5e',
  '체육': '#84cc16', '정보': '#6366f1', '기타': '#6b7280'
};

/* ===== State ===== */
let questions = [];
let currentQuestionId = null;
let currentAnswers = [];
let questionsUnsubscribe = null;
let answersUnsubscribe = null;

/* ===== DOM Elements ===== */
const listView = document.getElementById('listView');
const detailView = document.getElementById('detailView');
const writeView = document.getElementById('writeView');
const loading = document.getElementById('loading');
const errorBanner = document.getElementById('errorBanner');
const errorBannerText = document.getElementById('errorBannerText');

const questionList = document.getElementById('questionList');
const emptyState = document.getElementById('emptyState');
const statsBar = document.getElementById('statsBar');
const searchInput = document.getElementById('searchInput');
const subjectFilter = document.getElementById('subjectFilter');
const sortSelect = document.getElementById('sortSelect');

const questionDetail = document.getElementById('questionDetail');
const answerList = document.getElementById('answerList');
const answerCount = document.getElementById('answerCount');
const noAnswers = document.getElementById('noAnswers');
const answerForm = document.getElementById('answerForm');

const questionForm = document.getElementById('questionForm');
const questionSubject = document.getElementById('questionSubject');
const toast = document.getElementById('toast');
const firebaseStatus = document.getElementById('firebaseStatus');

/* ===== Init ===== */
function init() {
  if (!initFirebase()) {
    showLoading(false);
    setFirebaseStatus('Firebase 연결 실패', false);
    showErrorBanner('Firebase SDK를 불러오지 못했습니다. 인터넷 연결을 확인하고 페이지를 새로고침하세요.');
    return;
  }

  populateSubjectOptions();
  restoreNickname();
  bindEvents();
  bindCharCounters();

  // 먼저 데이터 로드 (마이그레이션보다 우선)
  subscribeToQuestions();

  // 이전 localStorage 데이터는 백그라운드에서 이전 (화면 멈춤 방지)
  migrateLocalStorageToFirestore().catch(error => {
    console.error('마이그레이션 실패:', error);
    showToast('이전 질문 업로드 실패: ' + getFirebaseErrorMessage(error));
  });
}

function setFirebaseStatus(message, isOk) {
  if (!firebaseStatus) return;
  firebaseStatus.textContent = message;
  firebaseStatus.className = isOk ? 'footer__status--ok' : 'footer__status--error';
}

function populateSubjectOptions() {
  const filterDefault = subjectFilter.querySelector('option');
  subjectFilter.innerHTML = '';
  subjectFilter.appendChild(filterDefault);

  SUBJECTS.forEach(subject => {
    subjectFilter.appendChild(createOption(subject, subject));
    questionSubject.appendChild(createOption(subject, subject));
  });
}

function createOption(value, label) {
  const opt = document.createElement('option');
  opt.value = value;
  opt.textContent = label;
  return opt;
}

function restoreNickname() {
  const saved = localStorage.getItem(NICKNAME_KEY);
  if (saved) {
    document.getElementById('questionAuthor').value = saved;
    document.getElementById('answerAuthor').value = saved;
  }
}

function saveNickname(name) {
  localStorage.setItem(NICKNAME_KEY, name);
}

/* ===== Validation (Firestore 규칙과 일치) ===== */
function validateAuthor(author) {
  if (!author) return '닉네임을 입력해 주세요.';
  if (author.length > LIMITS.author) return `닉네임은 ${LIMITS.author}자 이하여야 합니다.`;
  return null;
}

function validateTitle(title) {
  if (!title) return '제목을 입력해 주세요.';
  if (title.length > LIMITS.title) return `제목은 ${LIMITS.title}자 이하여야 합니다.`;
  return null;
}

function validateContent(content) {
  if (!content) return '내용을 입력해 주세요.';
  if (content.length > LIMITS.content) return `내용은 ${LIMITS.content.toLocaleString()}자 이하여야 합니다.`;
  return null;
}

function validateSubject(subject) {
  if (!SUBJECTS.includes(subject)) return '올바른 교과목을 선택해 주세요.';
  return null;
}

function setFieldError(input, message) {
  clearFieldError(input);
  if (!message) return;

  input.classList.add(input.tagName === 'SELECT' ? 'select--error' : `${input.tagName.toLowerCase()}--error`);
  const err = document.createElement('p');
  err.className = 'field-error';
  err.textContent = message;
  err.dataset.fieldError = input.id;
  input.parentElement.appendChild(err);
}

function clearFieldError(input) {
  input.classList.remove('input--error', 'textarea--error', 'select--error');
  const err = input.parentElement.querySelector(`[data-field-error="${input.id}"]`);
  if (err) err.remove();
}

function clearFormErrors(form) {
  form.querySelectorAll('.input, .textarea, .select').forEach(clearFieldError);
}

function bindCharCounters() {
  setupCharCounter('questionContent', 'questionContentHint', LIMITS.content);
  setupCharCounter('answerContent', 'answerContentHint', LIMITS.content);
}

function setupCharCounter(inputId, hintId, max) {
  const input = document.getElementById(inputId);
  const hint = document.getElementById(hintId);
  if (!input || !hint) return;

  const update = () => {
    const len = input.value.length;
    hint.textContent = `${len.toLocaleString()} / ${max.toLocaleString()}자`;
    hint.classList.toggle('field-hint--warn', len > max * 0.9);
  };

  input.addEventListener('input', update);
  update();
}

/* ===== 이전 localStorage 데이터 → Firestore 이전 ===== */
async function migrateLocalStorageToFirestore() {
  const raw = localStorage.getItem(OLD_STORAGE_KEY);
  if (!raw) return;

  let oldQuestions;
  try {
    oldQuestions = JSON.parse(raw);
  } catch {
    localStorage.removeItem(OLD_STORAGE_KEY);
    return;
  }

  if (!Array.isArray(oldQuestions) || oldQuestions.length === 0) {
    localStorage.removeItem(OLD_STORAGE_KEY);
    return;
  }

  showToast(`이전 질문 ${oldQuestions.length}개를 클라우드로 옮기는 중...`);

  for (const q of oldQuestions) {
    const docRef = await db.collection(QUESTIONS_COLLECTION).add({
      subject: SUBJECTS.includes(q.subject) ? q.subject : '기타',
      author: (q.author || '익명').slice(0, LIMITS.author),
      title: (q.title || '제목 없음').slice(0, LIMITS.title),
      content: (q.content || '').slice(0, LIMITS.content),
      createdAt: typeof q.createdAt === 'number' ? q.createdAt : Date.now(),
      answerCount: Array.isArray(q.answers) ? q.answers.length : 0
    });

    if (Array.isArray(q.answers)) {
      for (const a of q.answers) {
        await docRef.collection('answers').add({
          author: (a.author || '익명').slice(0, LIMITS.author),
          content: (a.content || '').slice(0, LIMITS.content),
          createdAt: typeof a.createdAt === 'number' ? a.createdAt : Date.now()
        });
      }
    }
  }

  localStorage.removeItem(OLD_STORAGE_KEY);
  showToast('이전 질문이 클라우드에 저장되었습니다! 이제 모든 기기에서 볼 수 있어요.');
}

/* ===== Firebase: Real-time Listeners ===== */
const LOADING_TIMEOUT_MS = 12000;

function startLoadingTimeout() {
  clearLoadingTimeout();
  loadingTimeoutId = setTimeout(() => {
    showLoading(false);
    setFirebaseStatus('✗ 연결 시간 초과', false);
    showErrorBanner(
      'Firestore 연결 시간이 초과되었습니다. ' +
      '① Firebase 콘솔(gna2-b327c)에서 Firestore Database가 생성되어 있는지 ' +
      '② 규칙이 게시되어 있는지 확인한 뒤 [다시 시도]를 눌러주세요.'
    );
    loadQuestionsFallback();
  }, LOADING_TIMEOUT_MS);
}

function clearLoadingTimeout() {
  if (loadingTimeoutId) {
    clearTimeout(loadingTimeoutId);
    loadingTimeoutId = null;
  }
}

function handleQuestionsSnapshot(snapshot) {
  clearLoadingTimeout();
  questions = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data(),
    answers: []
  }));
  showLoading(false);
  hideErrorBanner();
  setFirebaseStatus(
    `✓ 클라우드 연결됨 · 질문 ${questions.length}개 (모든 기기 실시간 공유)`,
    true
  );
  renderList();

  if (currentQuestionId && detailView.classList.contains('view--active')) {
    const updated = questions.find(q => q.id === currentQuestionId);
    if (updated) renderDetailHeader(updated);
  }
}

function subscribeToQuestions() {
  showLoading(true);
  hideErrorBanner();
  startLoadingTimeout();

  if (questionsUnsubscribe) {
    questionsUnsubscribe();
    questionsUnsubscribe = null;
  }

  try {
    questionsUnsubscribe = db.collection(QUESTIONS_COLLECTION)
      .onSnapshot(
        snapshot => handleQuestionsSnapshot(snapshot),
        error => {
          console.error('질문 목록 로드 실패:', error);
          clearLoadingTimeout();
          showLoading(false);
          setFirebaseStatus('✗ 클라우드 연결 실패', false);
          showErrorBanner(getFirebaseErrorMessage(error));
          showToast(getFirebaseErrorMessage(error));
          loadQuestionsFallback();
        }
      );
  } catch (error) {
    console.error('Firestore 구독 실패:', error);
    clearLoadingTimeout();
    showLoading(false);
    showErrorBanner(getFirebaseErrorMessage(error));
    loadQuestionsFallback();
  }
}

async function loadQuestionsFallback() {
  try {
    const snapshot = await db.collection(QUESTIONS_COLLECTION).get();
    handleQuestionsSnapshot(snapshot);
  } catch (error) {
    console.error('폴백 로드 실패:', error);
    showLoading(false);
    setFirebaseStatus('✗ 클라우드 연결 실패', false);
    if (!errorBanner.hidden) return;
    showErrorBanner(getFirebaseErrorMessage(error));
  }
}

function retryConnection() {
  hideErrorBanner();
  subscribeToQuestions();
}

function subscribeToAnswers(questionId) {
  if (answersUnsubscribe) {
    answersUnsubscribe();
    answersUnsubscribe = null;
  }

  answersUnsubscribe = db.collection(QUESTIONS_COLLECTION)
    .doc(questionId)
    .collection('answers')
    .onSnapshot(
      snapshot => {
        currentAnswers = snapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        renderAnswers();
      },
      error => {
        console.error('답변 로드 실패:', error);
        showToast(getFirebaseErrorMessage(error));
      }
    );
}

function unsubscribeAnswers() {
  if (answersUnsubscribe) {
    answersUnsubscribe();
    answersUnsubscribe = null;
  }
  currentAnswers = [];
}

/* ===== Navigation ===== */
function showView(view) {
  [listView, detailView, writeView].forEach(v => {
    v.classList.remove('view--active');
    v.hidden = true;
  });
  view.classList.add('view--active');
  view.hidden = false;
}

function showList() {
  currentQuestionId = null;
  unsubscribeAnswers();
  showView(listView);
  renderList();
}

function showDetail(id) {
  currentQuestionId = id;
  showView(detailView);
  renderDetail(id);
  subscribeToAnswers(id);
}

function showWrite() {
  questionForm.reset();
  clearFormErrors(questionForm);
  restoreNickname();
  bindCharCounters();
  showView(writeView);
}

/* ===== Render List ===== */
function renderList() {
  const filtered = getFilteredQuestions();

  if (filtered.length === 0) {
    questionList.innerHTML = '';
    emptyState.hidden = questions.length > 0;
    statsBar.textContent = questions.length > 0 ? '검색 결과가 없습니다.' : '';
    return;
  }

  emptyState.hidden = true;
  const totalAnswers = filtered.reduce((sum, q) => sum + (q.answerCount || 0), 0);
  statsBar.textContent = `총 ${filtered.length}개 질문 · ${totalAnswers}개 답변`;

  questionList.innerHTML = filtered.map(q => `
    <li>
      <article class="question-card" data-id="${q.id}" tabindex="0" role="button" aria-label="${escapeHtml(q.title)}">
        <div class="question-card__top">${subjectBadge(q.subject)}</div>
        <h3 class="question-card__title">${escapeHtml(q.title)}</h3>
        <p class="question-card__preview">${escapeHtml(q.content)}</p>
        <div class="question-card__meta">
          <span>${escapeHtml(q.author)}</span>
          <span>${formatDate(q.createdAt)}</span>
          ${answerBadge(q.answerCount || 0)}
        </div>
      </article>
    </li>
  `).join('');

  questionList.querySelectorAll('.question-card').forEach(card => {
    card.addEventListener('click', () => showDetail(card.dataset.id));
    card.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        showDetail(card.dataset.id);
      }
    });
  });
}

function getFilteredQuestions() {
  const query = searchInput.value.trim().toLowerCase();
  const subject = subjectFilter.value;
  const sort = sortSelect.value;

  let result = [...questions];

  if (subject) result = result.filter(q => q.subject === subject);

  if (query) {
    result = result.filter(q =>
      q.title.toLowerCase().includes(query) ||
      q.content.toLowerCase().includes(query) ||
      q.author.toLowerCase().includes(query)
    );
  }

  switch (sort) {
    case 'oldest':
      result.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      break;
    case 'mostAnswers':
      result.sort((a, b) =>
        (b.answerCount || 0) - (a.answerCount || 0) ||
        toMillis(b.createdAt) - toMillis(a.createdAt)
      );
      break;
    default:
      result.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  }

  return result;
}

/* ===== Render Detail ===== */
function renderDetail(id) {
  const q = questions.find(item => item.id === id);
  if (!q) {
    showToast('질문을 찾을 수 없습니다.');
    showList();
    return;
  }

  renderDetailHeader(q);
  renderAnswers();
  answerForm.reset();
  clearFormErrors(answerForm);
  restoreNickname();
  bindCharCounters();
}

function renderDetailHeader(q) {
  questionDetail.innerHTML = `
    <div class="question-detail__top">${subjectBadge(q.subject)}</div>
    <h2 class="question-detail__title">${escapeHtml(q.title)}</h2>
    <div class="question-detail__content">${escapeHtml(q.content)}</div>
    <div class="question-detail__meta">
      <span>작성자: ${escapeHtml(q.author)}</span>
      <span>${formatDate(q.createdAt)}</span>
    </div>
    <div class="question-detail__actions">
      <button type="button" class="btn btn--danger" id="deleteQuestionBtn">질문 삭제</button>
    </div>
  `;

  document.getElementById('deleteQuestionBtn').addEventListener('click', () => {
    if (confirm('이 질문과 모든 답변을 삭제할까요?')) {
      deleteQuestion(q.id);
    }
  });
}

function renderAnswers() {
  const count = currentAnswers.length;
  answerCount.textContent = count;
  noAnswers.hidden = count > 0;

  if (count === 0) {
    answerList.innerHTML = '';
    return;
  }

  answerList.innerHTML = currentAnswers.map(a => `
    <li>
      <article class="answer-card">
        <div class="answer-card__header">
          <span class="answer-card__author">${escapeHtml(a.author)}</span>
          <span class="answer-card__date">${formatDate(a.createdAt)}</span>
        </div>
        <div class="answer-card__content">${escapeHtml(a.content)}</div>
      </article>
    </li>
  `).join('');
}

/* ===== CRUD (Firebase) ===== */
async function addQuestion(data) {
  clearFormErrors(questionForm);

  const authorErr = validateAuthor(data.author);
  const titleErr = validateTitle(data.title);
  const contentErr = validateContent(data.content);
  const subjectErr = validateSubject(data.subject);

  if (authorErr) setFieldError(document.getElementById('questionAuthor'), authorErr);
  if (titleErr) setFieldError(document.getElementById('questionTitle'), titleErr);
  if (contentErr) setFieldError(document.getElementById('questionContent'), contentErr);
  if (subjectErr) setFieldError(questionSubject, subjectErr);
  if (authorErr || titleErr || contentErr || subjectErr) return;

  const submitBtn = questionForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const docRef = await db.collection(QUESTIONS_COLLECTION).add({
      subject: data.subject,
      author: data.author,
      title: data.title,
      content: data.content,
      createdAt: Date.now(),
      answerCount: 0
    });

    saveNickname(data.author);
    showToast('클라우드에 질문이 저장되었습니다! 다른 기기에서도 보입니다.');
    showDetail(docRef.id);
  } catch (error) {
    console.error('질문 등록 실패:', error);
    const msg = getFirebaseErrorMessage(error);
    showToast(msg);
    if (error.code === 'permission-denied') showErrorBanner(msg);
  } finally {
    submitBtn.disabled = false;
  }
}

async function deleteQuestion(id) {
  try {
    const answersSnapshot = await db.collection(QUESTIONS_COLLECTION)
      .doc(id)
      .collection('answers')
      .get();

    const batch = db.batch();
    answersSnapshot.docs.forEach(doc => batch.delete(doc.ref));
    batch.delete(db.collection(QUESTIONS_COLLECTION).doc(id));
    await batch.commit();

    showToast('질문이 삭제되었습니다.');
    showList();
  } catch (error) {
    console.error('질문 삭제 실패:', error);
    showToast(getFirebaseErrorMessage(error));
  }
}

async function addAnswer(questionId, data) {
  clearFormErrors(answerForm);

  const authorErr = validateAuthor(data.author);
  const contentErr = validateContent(data.content);
  if (authorErr) setFieldError(document.getElementById('answerAuthor'), authorErr);
  if (contentErr) setFieldError(document.getElementById('answerContent'), contentErr);
  if (authorErr || contentErr) return;

  const submitBtn = answerForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const questionRef = db.collection(QUESTIONS_COLLECTION).doc(questionId);

    await questionRef.collection('answers').add({
      author: data.author,
      content: data.content,
      createdAt: Date.now()
    });

    await questionRef.update({
      answerCount: firebase.firestore.FieldValue.increment(1)
    });

    saveNickname(data.author);
    showToast('답변이 등록되었습니다!');
    answerForm.reset();
    restoreNickname();
    bindCharCounters();
  } catch (error) {
    console.error('답변 등록 실패:', error);
    showToast(getFirebaseErrorMessage(error));
  } finally {
    submitBtn.disabled = false;
  }
}

/* ===== Helpers ===== */
function toMillis(value) {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (value.toDate) return value.toDate().getTime();
  return 0;
}

function getFirebaseErrorMessage(error) {
  switch (error.code) {
    case 'permission-denied':
      return 'Firestore 권한 오류입니다. Firebase 콘솔(gna2-b327c) → Firestore Database → 규칙 탭에서 allow read, write: if true; 규칙을 게시하세요.';
    case 'unavailable':
      return 'Firebase 서버에 연결할 수 없습니다. 인터넷 연결을 확인하세요.';
    case 'failed-precondition':
      return 'Firestore 설정을 확인하세요. Firebase 콘솔에서 Firestore Database가 생성되어 있는지 확인하세요.';
    case 'not-found':
      return 'Firestore Database가 없습니다. Firebase 콘솔에서 Firestore를 먼저 만들어 주세요.';
    default:
      return error.message || '알 수 없는 오류가 발생했습니다.';
  }
}

function subjectBadge(subject) {
  const color = SUBJECT_COLORS[subject] || '#6b7280';
  return `<span class="subject-badge" style="background:${color}18;color:${color}">${escapeHtml(subject)}</span>`;
}

function answerBadge(count) {
  if (count === 0) {
    return `<span class="answer-badge answer-badge--empty">답변 대기</span>`;
  }
  return `<span class="answer-badge">💬 답변 ${count}</span>`;
}

function formatDate(timestamp) {
  const ms = toMillis(timestamp);
  if (!ms) return '';

  const d = new Date(ms);
  const now = new Date();
  const diff = now - d;

  if (diff < 60000) return '방금 전';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}분 전`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}시간 전`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}일 전`;

  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function showLoading(show) {
  loading.classList.toggle('loading--hidden', !show);
  loading.setAttribute('aria-busy', show ? 'true' : 'false');
}

function showErrorBanner(message) {
  errorBannerText.textContent = message;
  errorBanner.hidden = false;
}

function hideErrorBanner() {
  errorBanner.hidden = true;
}

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('toast--show'), 3000);
}

/* ===== Events ===== */
function bindEvents() {
  document.getElementById('newQuestionBtn').addEventListener('click', showWrite);
  document.getElementById('emptyNewBtn').addEventListener('click', showWrite);
  document.getElementById('backBtn').addEventListener('click', showList);
  document.getElementById('writeBackBtn').addEventListener('click', showList);
  document.getElementById('cancelWriteBtn').addEventListener('click', showList);
  document.getElementById('errorBannerClose').addEventListener('click', hideErrorBanner);
  document.getElementById('retryBtn').addEventListener('click', retryConnection);

  document.getElementById('copyLinkBtn').addEventListener('click', () => {
    const url = document.getElementById('shareLink').href;
    navigator.clipboard.writeText(url).then(() => {
      showToast('주소가 복사되었습니다! 다른 사람에게 공유하세요.');
    }).catch(() => {
      showToast(url);
    });
  });

  searchInput.addEventListener('input', renderList);
  subjectFilter.addEventListener('change', renderList);
  sortSelect.addEventListener('change', renderList);

  questionForm.addEventListener('submit', e => {
    e.preventDefault();
    addQuestion({
      subject: questionSubject.value,
      author: document.getElementById('questionAuthor').value.trim(),
      title: document.getElementById('questionTitle').value.trim(),
      content: document.getElementById('questionContent').value.trim()
    });
  });

  answerForm.addEventListener('submit', e => {
    e.preventDefault();
    addAnswer(currentQuestionId, {
      author: document.getElementById('answerAuthor').value.trim(),
      content: document.getElementById('answerContent').value.trim()
    });
  });
}

/* ===== Start ===== */
init();
