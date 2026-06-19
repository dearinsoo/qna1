/* ===== Constants ===== */
const STORAGE_KEY = 'qna_board_data';
const NICKNAME_KEY = 'qna_nickname';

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

/* ===== DOM Elements ===== */
const listView = document.getElementById('listView');
const detailView = document.getElementById('detailView');
const writeView = document.getElementById('writeView');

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

/* ===== Init ===== */
function init() {
  loadData();
  populateSubjectOptions();
  restoreNickname();
  bindEvents();
  renderList();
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

/* ===== Data ===== */
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    questions = raw ? JSON.parse(raw) : [];
  } catch {
    questions = [];
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(questions));
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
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
  showView(listView);
  renderList();
}

function showDetail(id) {
  currentQuestionId = id;
  showView(detailView);
  renderDetail(id);
}

function showWrite() {
  questionForm.reset();
  restoreNickname();
  showView(writeView);
}

/* ===== Render List ===== */
function renderList() {
  const filtered = getFilteredQuestions();

  if (filtered.length === 0) {
    questionList.innerHTML = '';
    emptyState.hidden = questions.length > 0;
    statsBar.textContent = questions.length > 0
      ? '검색 결과가 없습니다.'
      : '';
    return;
  }

  emptyState.hidden = true;
  const totalAnswers = filtered.reduce((sum, q) => sum + q.answers.length, 0);
  statsBar.textContent = `총 ${filtered.length}개 질문 · ${totalAnswers}개 답변`;

  questionList.innerHTML = filtered.map(q => `
    <li>
      <article class="question-card" data-id="${q.id}" tabindex="0" role="button" aria-label="${escapeHtml(q.title)}">
        <div class="question-card__top">
          ${subjectBadge(q.subject)}
        </div>
        <h3 class="question-card__title">${escapeHtml(q.title)}</h3>
        <p class="question-card__preview">${escapeHtml(q.content)}</p>
        <div class="question-card__meta">
          <span>${escapeHtml(q.author)}</span>
          <span>${formatDate(q.createdAt)}</span>
          ${answerBadge(q.answers.length)}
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

  if (subject) {
    result = result.filter(q => q.subject === subject);
  }

  if (query) {
    result = result.filter(q =>
      q.title.toLowerCase().includes(query) ||
      q.content.toLowerCase().includes(query) ||
      q.author.toLowerCase().includes(query)
    );
  }

  switch (sort) {
    case 'oldest':
      result.sort((a, b) => a.createdAt - b.createdAt);
      break;
    case 'mostAnswers':
      result.sort((a, b) => b.answers.length - a.answers.length || b.createdAt - a.createdAt);
      break;
    default:
      result.sort((a, b) => b.createdAt - a.createdAt);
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

  questionDetail.innerHTML = `
    <div class="question-detail__top">
      ${subjectBadge(q.subject)}
    </div>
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
      deleteQuestion(id);
    }
  });

  answerCount.textContent = q.answers.length;
  noAnswers.hidden = q.answers.length > 0;

  if (q.answers.length === 0) {
    answerList.innerHTML = '';
  } else {
    const sorted = [...q.answers].sort((a, b) => a.createdAt - b.createdAt);
    answerList.innerHTML = sorted.map(a => `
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

  answerForm.reset();
  restoreNickname();
}

/* ===== CRUD ===== */
function addQuestion(data) {
  const question = {
    id: generateId(),
    subject: data.subject,
    author: data.author,
    title: data.title,
    content: data.content,
    createdAt: Date.now(),
    answers: []
  };
  questions.unshift(question);
  saveData();
  saveNickname(data.author);
  showToast('질문이 등록되었습니다!');
  showDetail(question.id);
}

function deleteQuestion(id) {
  questions = questions.filter(q => q.id !== id);
  saveData();
  showToast('질문이 삭제되었습니다.');
  showList();
}

function addAnswer(questionId, data) {
  const q = questions.find(item => item.id === questionId);
  if (!q) return;

  q.answers.push({
    id: generateId(),
    author: data.author,
    content: data.content,
    createdAt: Date.now()
  });
  saveData();
  saveNickname(data.author);
  showToast('답변이 등록되었습니다!');
  renderDetail(questionId);
}

/* ===== Helpers ===== */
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
  const d = new Date(timestamp);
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

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('toast--show'), 2500);
}

/* ===== Events ===== */
function bindEvents() {
  document.getElementById('newQuestionBtn').addEventListener('click', showWrite);
  document.getElementById('emptyNewBtn').addEventListener('click', showWrite);
  document.getElementById('backBtn').addEventListener('click', showList);
  document.getElementById('writeBackBtn').addEventListener('click', showList);
  document.getElementById('cancelWriteBtn').addEventListener('click', showList);

  searchInput.addEventListener('input', renderList);
  subjectFilter.addEventListener('change', renderList);
  sortSelect.addEventListener('change', renderList);

  questionForm.addEventListener('submit', e => {
    e.preventDefault();
    const author = document.getElementById('questionAuthor').value.trim();
    const title = document.getElementById('questionTitle').value.trim();
    const content = document.getElementById('questionContent').value.trim();
    const subject = questionSubject.value;

    if (!author || !title || !content || !subject) return;

    addQuestion({ subject, author, title, content });
  });

  answerForm.addEventListener('submit', e => {
    e.preventDefault();
    const author = document.getElementById('answerAuthor').value.trim();
    const content = document.getElementById('answerContent').value.trim();

    if (!author || !content || !currentQuestionId) return;

    addAnswer(currentQuestionId, { author, content });
  });
}

/* ===== Start ===== */
init();
