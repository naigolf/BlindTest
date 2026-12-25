/**
 * Tea Sensory Lab - Main Application Logic (Tasting Form + Admin Settings)
 */

const CRITERIA_TYPES = {
  ranking: {
    label: 'เรียงลำดับ (Ranking 1–N)',
    shortLabel: 'เรียงลำดับ',
    desc: 'แตะเรียงลำดับสินค้าจากชอบมากที่สุดไปน้อยที่สุด (เช่น 3 > 5 > 9 > 4 > 7)',
    badgeClass: 'bg-emerald-100 text-emerald-800'
  },
  compare: {
    label: 'เปรียบเทียบเป็นคู่ (A vs B)',
    shortLabel: 'เปรียบเทียบคู่',
    desc: 'จับคู่สินค้า เช่น ตัวที่ 1 กับ 2 แล้วเลือกตัวที่ชอบกว่า',
    badgeClass: 'bg-blue-100 text-blue-800'
  },
  rating: {
    label: 'ให้คะแนน (Rating 1–5 หรือ 1–10)',
    shortLabel: 'ให้คะแนน',
    desc: 'ให้คะแนนสินค้าแต่ละตัวในด้านนี้',
    badgeClass: 'bg-amber-100 text-amber-800'
  },
  jar: {
    label: 'ระดับความพอดี (อ่อนไป / พอดี / เข้มไป)',
    shortLabel: 'ระดับความพอดี (JAR)',
    desc: 'มาตรฐาน Sensory Test ประเมินว่าความเข้ม/รสชาติพอดีหรือไม่',
    badgeClass: 'bg-purple-100 text-purple-800'
  },
  choice: {
    label: 'เลือกตัวที่ชอบที่สุด (Pick Winner)',
    shortLabel: 'เลือกตัวที่ชอบ',
    desc: 'เลือกสินค้าที่โดดเด่นที่สุด 1 ตัว หรือหลายตัว',
    badgeClass: 'bg-rose-100 text-rose-800'
  }
};

// ====== Global App State ======
const state = {
  currentTab: 'tasting',
  sessions: [],
  activeSession: null,
  testers: [],
  submittedTesters: [],

  // Tasting Form State
  selectedTester: '',
  answers: {}, // criteriaId -> answer object

  // Settings Editor State
  editingSessionId: null,
  editorProducts: [],
  editorCriteria: []
};

// ====== Initialization ======
document.addEventListener('DOMContentLoaded', () => {
  updateDashboardLinks();
  updateConnectionBadge();
  loadInitialData();
});

function getTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function updateDashboardLinks() {
  const apiUrl = TeaAPI.getApiUrl();
  const href = apiUrl ? `dashboard.html?api=${encodeURIComponent(apiUrl)}` : 'dashboard.html';
  const el1 = document.getElementById('dashboard-link');
  const el2 = document.getElementById('modal-dashboard-link');
  if (el1) el1.href = href;
  if (el2) el2.href = href;
}

function updateConnectionBadge() {
  const badge = document.getElementById('connection-badge');
  const statusText = document.getElementById('gas-status-text');
  const urlInput = document.getElementById('gas-url-input');
  const apiUrl = TeaAPI.getApiUrl();

  if (urlInput) urlInput.value = apiUrl;

  if (TeaAPI.isDemoMode()) {
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> โหมดทดลอง (Local)';
    if (statusText) statusText.textContent = 'สถานะ: โหมดทดลองใช้งาน (เก็บข้อมูลในเบราว์เซอร์)';
  } else {
    badge.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> เชื่อมต่อ Google Sheet แล้ว';
    if (statusText) statusText.textContent = 'สถานะ: เชื่อมต่อ Google Apps Script พร้อมใช้งาน';
  }
}

async function loadInitialData() {
  document.getElementById('loading-state').classList.remove('hidden');
  document.getElementById('view-tasting').classList.add('hidden');
  document.getElementById('view-settings').classList.add('hidden');

  try {
    const data = await TeaAPI.getBootstrap();
    state.sessions = data.sessions || [];
    state.activeSession = data.activeSession || null;
    state.testers = data.testers || [];
    state.submittedTesters = data.submittedTesters || [];

    initTastingStateFromActive();
    loadEditorFromSession(state.activeSession);

    document.getElementById('loading-state').classList.add('hidden');
    switchTab(state.currentTab);
  } catch (err) {
    document.getElementById('loading-state').innerHTML = `
      <div class="max-w-md mx-auto bg-white rounded-2xl border border-red-200 p-6">
        <p class="text-red-600 font-bold mb-1">ไม่สามารถเชื่อมต่อข้อมูลได้</p>
        <p class="text-xs text-gray-500 mb-4">${escapeHtml(err.message)}</p>
        <button onclick="loadInitialData()" class="px-4 py-2 rounded-xl bg-tea-600 text-white text-sm font-semibold">ลองใหม่อีกครั้ง</button>
      </div>
    `;
  }
}

async function refreshData() {
  showToast('กำลังอัปเดตข้อมูลล่าสุด...', 'info');
  await loadInitialData();
  showToast('อัปเดตข้อมูลเรียบร้อย', 'success');
}

function switchTab(tab) {
  state.currentTab = tab;
  const tastingView = document.getElementById('view-tasting');
  const settingsView = document.getElementById('view-settings');
  const tabTasting = document.getElementById('tab-tasting');
  const tabSettings = document.getElementById('tab-settings');

  if (tab === 'tasting') {
    tastingView.classList.remove('hidden');
    settingsView.classList.add('hidden');
    tabTasting.className = 'tap-btn flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 bg-tea-600 text-white shadow-sm';
    tabSettings.className = 'tap-btn flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 text-gray-600 hover:text-tea-700';
    renderTastingView();
  } else {
    tastingView.classList.add('hidden');
    settingsView.classList.remove('hidden');
    tabSettings.className = 'tap-btn flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 bg-tea-600 text-white shadow-sm';
    tabTasting.className = 'tap-btn flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 text-gray-600 hover:text-tea-700';
    renderSettingsView();
  }
  lucide.createIcons();
}

// =========================================================================
// TAB 1: หน้าผลเทส (TASTING FORM)
// =========================================================================

function initTastingStateFromActive() {
  state.answers = {};
  if (!state.activeSession) return;
  (state.activeSession.criteria || []).forEach(c => {
    if (c.type === 'ranking') {
      state.answers[c.id] = { order: [] };
    } else if (c.type === 'compare') {
      const pairs = getEffectivePairs(c, state.activeSession.products || []);
      state.answers[c.id] = {
        comparisons: pairs.map(p => ({ a: p.a, b: p.b, winner: '' }))
      };
    } else if (c.type === 'rating') {
      state.answers[c.id] = { scores: {} };
    } else if (c.type === 'jar') {
      state.answers[c.id] = { levels: {} };
    } else if (c.type === 'choice') {
      state.answers[c.id] = { selected: [] };
    }
  });
}

function getEffectivePairs(criteria, products) {
  const configured = (criteria.config && Array.isArray(criteria.config.pairs)) ? criteria.config.pairs : [];
  const validIds = new Set(products.map(p => p.id));
  const clean = configured.filter(p => p.a && p.b && p.a !== p.b && validIds.has(p.a) && validIds.has(p.b));
  if (clean.length > 0) return clean;
  // fallback: จับคู่ตัวแรกกับตัวที่สอง
  if (products.length >= 2) {
    return [{ a: products[0].id, b: products[1].id }];
  }
  return [];
}

function renderTastingView() {
  const session = state.activeSession;
  const formWrapper = document.getElementById('tasting-form-wrapper');
  const noSessionAlert = document.getElementById('no-session-alert');
  const activeCard = document.getElementById('active-session-card');

  if (!session) {
    activeCard.classList.add('hidden');
    formWrapper.classList.add('hidden');
    noSessionAlert.classList.remove('hidden');
    return;
  }

  activeCard.classList.remove('hidden');
  formWrapper.classList.remove('hidden');
  noSessionAlert.classList.add('hidden');

  document.getElementById('tasting-title-display').textContent = session.test_name;
  document.getElementById('tasting-date-display').textContent = formatThaiDate(session.test_date);
  document.getElementById('tasting-product-count').textContent = (session.products || []).length;
  document.getElementById('tasting-criteria-count').textContent = (session.criteria || []).length;
  document.getElementById('tasting-submitted-count').textContent = state.submittedTesters.length;

  const pillsEl = document.getElementById('tasting-product-pills');
  pillsEl.innerHTML = (session.products || []).map(p => `
    <span class="px-2.5 py-1 rounded-lg bg-white/15 text-white text-xs font-medium">${escapeHtml(p.name)}</span>
  `).join('');

  renderTesterList();
  renderTastingCriteria();
  updateFormProgress();
}

function renderTesterList() {
  const grid = document.getElementById('tester-grid');
  const query = (document.getElementById('tester-search')?.value || '').trim().toLowerCase();
  const filtered = state.testers.filter(t =>
    t.name.toLowerCase().includes(query) || (t.department || '').toLowerCase().includes(query)
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-4 text-sm text-gray-400">ไม่พบรายชื่อผู้เทส</div>`;
    return;
  }

  grid.innerHTML = filtered.map(t => {
    const isSelected = state.selectedTester === t.name;
    const isSubmitted = state.submittedTesters.includes(t.name);
    return `
      <button
        type="button"
        onclick="selectTester('${escapeAttr(t.name)}')"
        class="tap-btn relative text-left p-3 rounded-xl border-2 transition-all ${
          isSelected
            ? 'border-tea-600 bg-tea-50 shadow-sm'
            : 'border-cream-200 bg-white hover:border-tea-300'
        }"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="font-bold text-sm ${isSelected ? 'text-tea-800' : 'text-gray-800'} truncate">${escapeHtml(t.name)}</span>
          ${isSelected ? '<span class="w-5 h-5 rounded-full bg-tea-600 text-white flex items-center justify-center text-xs shrink-0">✓</span>' : ''}
        </div>
        <div class="flex items-center justify-between mt-1">
          <span class="text-xs text-gray-500 truncate">${escapeHtml(t.department || 'เจ้าหน้าที่')}</span>
          ${isSubmitted ? '<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">ส่งแล้ว</span>' : ''}
        </div>
      </button>
    `;
  }).join('');
}

function selectTester(name) {
  state.selectedTester = name;
  renderTesterList();
  updateFormProgress();
}

function renderTastingCriteria() {
  const container = document.getElementById('tasting-criteria-container');
  const session = state.activeSession;
  if (!session) return;
  const products = session.products || [];
  const criteriaList = session.criteria || [];
  const productMap = Object.fromEntries(products.map(p => [p.id, p]));

  container.innerHTML = criteriaList.map((c, idx) => {
    const meta = CRITERIA_TYPES[c.type] || CRITERIA_TYPES.ranking;
    const isDone = isCriteriaCompleted(c);
    let bodyHtml = '';

    if (c.type === 'ranking') {
      bodyHtml = renderRankingWidget(c, products, productMap);
    } else if (c.type === 'compare') {
      bodyHtml = renderCompareWidget(c, products, productMap);
    } else if (c.type === 'rating') {
      bodyHtml = renderRatingWidget(c, products);
    } else if (c.type === 'jar') {
      bodyHtml = renderJarWidget(c, products);
    } else if (c.type === 'choice') {
      bodyHtml = renderChoiceWidget(c, products);
    }

    return `
      <div class="bg-white rounded-2xl border ${isDone ? 'border-emerald-300' : 'border-cream-200'} shadow-sm p-5 transition-colors">
        <div class="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div class="flex items-start gap-2.5">
            <span class="w-7 h-7 rounded-full ${isDone ? 'bg-emerald-600' : 'bg-tea-600'} text-white text-sm font-bold flex items-center justify-center shrink-0 mt-0.5">
              ${isDone ? '✓' : (idx + 2)}
            </span>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-base font-bold text-gray-800">${escapeHtml(c.name)}</h3>
                <span class="text-xs px-2.5 py-0.5 rounded-full font-semibold ${meta.badgeClass}">${meta.shortLabel}</span>
              </div>
              <p class="text-xs text-gray-500 mt-0.5">${getCriteriaInstruction(c, products.length)}</p>
            </div>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }).join('');

  lucide.createIcons();
}

function getCriteriaInstruction(c, totalProducts) {
  if (c.type === 'ranking') {
    const maxRank = Math.min(Number(c.config?.maxRank) || totalProducts, totalProducts);
    return `กดเลือกสินค้าตามลำดับที่ชอบ จากอันดับ 1 (ชอบที่สุด) ถึงอันดับ ${maxRank}`;
  }
  if (c.type === 'compare') return 'กดเลือกสินค้าที่ชอบมากกว่าในแต่ละคู่';
  if (c.type === 'rating') return `กดให้คะแนนแต่ละสินค้า (1 = น้อยที่สุด, ${c.config?.maxScore || 10} = ดีที่สุด)`;
  if (c.type === 'jar') return 'ประเมินระดับความเข้ม/รสชาติของแต่ละสินค้าว่า อ่อนไป พอดี หรือ เข้มไป';
  if (c.type === 'choice') return c.config?.multiple ? 'กดเลือกสินค้าที่ชอบได้มากกว่า 1 รายการ' : 'กดเลือกสินค้าที่ชอบที่สุด 1 รายการ';
  return '';
}

// --- Widget 1: Ranking ---
function renderRankingWidget(c, products, productMap) {
  const ans = state.answers[c.id] || { order: [] };
  const order = ans.order || [];
  const maxRank = Math.min(Number(c.config?.maxRank) || products.length, products.length);

  const summaryBar = order.length > 0
    ? `
      <div class="mb-4 p-3 rounded-xl bg-tea-50 border border-tea-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 text-sm">
          <span class="text-xs font-bold text-tea-700 mr-1">ลำดับที่เลือก:</span>
          ${order.map((pid, idx) => `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-tea-200 font-bold text-tea-800 shadow-2xs">
              <span class="text-xs text-tea-500">${idx + 1}.</span>${escapeHtml(productMap[pid]?.name || pid)}
            </span>
            ${idx < order.length - 1 ? '<span class="text-tea-400 font-bold">›</span>' : ''}
          `).join('')}
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="undoRanking('${c.id}')" class="tap-btn px-2.5 py-1 rounded-lg bg-white border border-cream-300 text-xs font-semibold text-gray-600 hover:bg-cream-100">ย้อนกลับ</button>
          <button type="button" onclick="clearRanking('${c.id}')" class="tap-btn px-2.5 py-1 rounded-lg bg-white border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50">ล้างลำดับ</button>
        </div>
      </div>
    `
    : `<div class="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">แตะที่ปุ่มสินค้าด้านล่างเพื่อเรียงอันดับ 1 → ${maxRank} (แตะซ้ำเพื่อเอาออก)</div>`;

  const buttons = products.map(p => {
    const rankIdx = order.indexOf(p.id);
    const isRanked = rankIdx >= 0;
    const isFull = !isRanked && order.length >= maxRank;
    return `
      <button
        type="button"
        ${isFull ? 'disabled' : ''}
        onclick="toggleRankingItem('${c.id}', '${p.id}', ${maxRank})"
        class="tap-btn p-3.5 rounded-xl border-2 flex items-center justify-between gap-2 text-left ${
          isRanked
            ? 'border-tea-600 bg-tea-600 text-white shadow-sm'
            : isFull
              ? 'border-cream-200 bg-cream-100 text-gray-400 cursor-not-allowed'
              : 'border-cream-300 bg-white hover:border-tea-400 text-gray-800'
        }"
      >
        <span class="font-bold text-base truncate">${escapeHtml(p.name)}</span>
        <span class="rank-badge ${isRanked ? 'bg-white text-tea-700' : 'bg-cream-100 text-gray-400'}">
          ${isRanked ? (rankIdx + 1) : '–'}
        </span>
      </button>
    `;
  }).join('');

  return `${summaryBar}<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">${buttons}</div>`;
}

function toggleRankingItem(criteriaId, productId, maxRank) {
  const ans = state.answers[criteriaId] || { order: [] };
  const idx = ans.order.indexOf(productId);
  if (idx >= 0) {
    ans.order.splice(idx, 1);
  } else if (ans.order.length < maxRank) {
    ans.order.push(productId);
  }
  state.answers[criteriaId] = ans;
  renderTastingCriteria();
  updateFormProgress();
}

function undoRanking(criteriaId) {
  const ans = state.answers[criteriaId];
  if (ans && ans.order.length > 0) {
    ans.order.pop();
    renderTastingCriteria();
    updateFormProgress();
  }
}

function clearRanking(criteriaId) {
  state.answers[criteriaId] = { order: [] };
  renderTastingCriteria();
  updateFormProgress();
}

// --- Widget 2: Compare (Pairwise) ---
function renderCompareWidget(c, products, productMap) {
  const ans = state.answers[c.id] || { comparisons: [] };
  const allowTie = Boolean(c.config?.allowTie);

  if (!ans.comparisons || ans.comparisons.length === 0) {
    return `<p class="text-sm text-gray-400">ยังไม่ได้กำหนดคู่เปรียบเทียบ (กรุณาเพิ่มสินค้าอย่างน้อย 2 ตัวในหน้าตั้งค่า)</p>`;
  }

  return `
    <div class="space-y-3">
      ${ans.comparisons.map((pair, pIdx) => {
        const nameA = productMap[pair.a]?.name || pair.a;
        const nameB = productMap[pair.b]?.name || pair.b;
        const w = pair.winner;
        return `
          <div class="p-3 rounded-xl bg-cream-50 border border-cream-200">
            <div class="text-xs font-semibold text-gray-500 mb-2">คู่ที่ ${pIdx + 1}</div>
            <div class="grid ${allowTie ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5">
              <button
                type="button"
                onclick="selectCompareWinner('${c.id}', ${pIdx}, '${pair.a}')"
                class="tap-btn py-3.5 px-3 rounded-xl border-2 font-bold text-base flex items-center justify-center gap-2 ${
                  w === pair.a
                    ? 'border-tea-600 bg-tea-600 text-white shadow-sm'
                    : 'border-cream-300 bg-white hover:border-tea-400 text-gray-800'
                }"
              >
                ${w === pair.a ? '<span>🏆</span>' : ''}
                <span>${escapeHtml(nameA)}</span>
              </button>

              ${allowTie ? `
                <button
                  type="button"
                  onclick="selectCompareWinner('${c.id}', ${pIdx}, 'TIE')"
                  class="tap-btn py-3.5 px-2 rounded-xl border-2 font-bold text-sm flex items-center justify-center ${
                    w === 'TIE'
                      ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                      : 'border-cream-300 bg-white hover:border-amber-400 text-gray-600'
                  }"
                >
                  เสมอกัน
                </button>
              ` : ''}

              <button
                type="button"
                onclick="selectCompareWinner('${c.id}', ${pIdx}, '${pair.b}')"
                class="tap-btn py-3.5 px-3 rounded-xl border-2 font-bold text-base flex items-center justify-center gap-2 ${
                  w === pair.b
                    ? 'border-tea-600 bg-tea-600 text-white shadow-sm'
                    : 'border-cream-300 bg-white hover:border-tea-400 text-gray-800'
                }"
              >
                ${w === pair.b ? '<span>🏆</span>' : ''}
                <span>${escapeHtml(nameB)}</span>
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function selectCompareWinner(criteriaId, pairIdx, winnerId) {
  const ans = state.answers[criteriaId];
  if (!ans || !ans.comparisons[pairIdx]) return;
  ans.comparisons[pairIdx].winner = winnerId;
  renderTastingCriteria();
  updateFormProgress();
}

// --- Widget 3: Rating (1-5 or 1-10) ---
function renderRatingWidget(c, products) {
  const maxScore = Number(c.config?.maxScore) || 10;
  const scores = (state.answers[c.id] && state.answers[c.id].scores) || {};

  return `
    <div class="space-y-3">
      ${products.map(p => {
        const current = scores[p.id];
        let btns = '';
        for (let s = 1; s <= maxScore; s++) {
          const active = current === s;
          btns += `
            <button
              type="button"
              onclick="selectRatingScore('${c.id}', '${p.id}', ${s})"
              class="tap-btn flex-1 min-w-[34px] h-10 rounded-lg border font-bold text-sm ${
                active
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : 'border-cream-300 bg-white hover:border-amber-400 text-gray-700'
              }"
            >${s}</button>
          `;
        }
        return `
          <div class="p-3 rounded-xl bg-cream-50 border border-cream-200">
            <div class="flex items-center justify-between mb-2">
              <span class="font-bold text-sm text-gray-800">${escapeHtml(p.name)}</span>
              <span class="text-xs font-bold ${current ? 'text-amber-700' : 'text-gray-400'}">
                ${current ? `${current} / ${maxScore} คะแนน` : 'ยังไม่ให้คะแนน'}
              </span>
            </div>
            <div class="flex flex-wrap gap-1.5">${btns}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function selectRatingScore(criteriaId, productId, score) {
  if (!state.answers[criteriaId]) state.answers[criteriaId] = { scores: {} };
  state.answers[criteriaId].scores[productId] = score;
  renderTastingCriteria();
  updateFormProgress();
}

// --- Widget 4: JAR (Just-About-Right) ---
function renderJarWidget(c, products) {
  const levels = (state.answers[c.id] && state.answers[c.id].levels) || {};
  const opts = [
    { key: 'too_weak', label: 'อ่อนไป', activeClass: 'border-sky-500 bg-sky-500 text-white' },
    { key: 'just_right', label: 'พอดี ✓', activeClass: 'border-emerald-600 bg-emerald-600 text-white' },
    { key: 'too_strong', label: 'เข้มไป', activeClass: 'border-orange-500 bg-orange-500 text-white' }
  ];

  return `
    <div class="space-y-2.5">
      ${products.map(p => {
        const cur = levels[p.id];
        return `
          <div class="p-3 rounded-xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span class="font-bold text-sm text-gray-800">${escapeHtml(p.name)}</span>
            <div class="grid grid-cols-3 gap-2 sm:w-80">
              ${opts.map(o => `
                <button
                  type="button"
                  onclick="selectJarLevel('${c.id}', '${p.id}', '${o.key}')"
                  class="tap-btn py-2 px-2 rounded-xl border-2 text-xs sm:text-sm font-bold ${
                    cur === o.key
                      ? o.activeClass + ' shadow-sm'
                      : 'border-cream-300 bg-white hover:border-tea-300 text-gray-700'
                  }"
                >${o.label}</button>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function selectJarLevel(criteriaId, productId, level) {
  if (!state.answers[criteriaId]) state.answers[criteriaId] = { levels: {} };
  state.answers[criteriaId].levels[productId] = level;
  renderTastingCriteria();
  updateFormProgress();
}

// --- Widget 5: Choice (Pick Winner) ---
function renderChoiceWidget(c, products) {
  const multiple = Boolean(c.config?.multiple);
  const selected = (state.answers[c.id] && state.answers[c.id].selected) || [];

  return `
    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
      ${products.map(p => {
        const isSel = selected.includes(p.id);
        return `
          <button
            type="button"
            onclick="toggleChoiceItem('${c.id}', '${p.id}', ${multiple})"
            class="tap-btn p-3.5 rounded-xl border-2 font-bold text-base flex items-center justify-between gap-2 ${
              isSel
                ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
                : 'border-cream-300 bg-white hover:border-rose-300 text-gray-800'
            }"
          >
            <span class="truncate">${escapeHtml(p.name)}</span>
            <span class="text-lg">${isSel ? '♥' : '○'}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function toggleChoiceItem(criteriaId, productId, multiple) {
  if (!state.answers[criteriaId]) state.answers[criteriaId] = { selected: [] };
  const arr = state.answers[criteriaId].selected;
  if (multiple) {
    const idx = arr.indexOf(productId);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(productId);
  } else {
    state.answers[criteriaId].selected = [productId];
  }
  renderTastingCriteria();
  updateFormProgress();
}

function isCriteriaCompleted(c) {
  const ans = state.answers[c.id];
  const products = (state.activeSession && state.activeSession.products) || [];
  if (!ans) return false;
  if (c.type === 'ranking') {
    const maxRank = Math.min(Number(c.config?.maxRank) || products.length, products.length);
    return Array.isArray(ans.order) && ans.order.length >= maxRank;
  }
  if (c.type === 'compare') {
    return Array.isArray(ans.comparisons) && ans.comparisons.length > 0 && ans.comparisons.every(p => Boolean(p.winner));
  }
  if (c.type === 'rating') {
    return products.length > 0 && products.every(p => ans.scores && ans.scores[p.id] !== undefined);
  }
  if (c.type === 'jar') {
    return products.length > 0 && products.every(p => ans.levels && ans.levels[p.id]);
  }
  if (c.type === 'choice') {
    return Array.isArray(ans.selected) && ans.selected.length > 0;
  }
  return false;
}

function updateFormProgress() {
  const criteriaList = (state.activeSession && state.activeSession.criteria) || [];
  const doneCount = criteriaList.filter(isCriteriaCompleted).length;
  const testerEl = document.getElementById('selected-tester-summary');
  const progEl = document.getElementById('progress-summary');
  if (testerEl) testerEl.textContent = state.selectedTester || 'ยังไม่ได้เลือก';
  if (progEl) progEl.textContent = `${doneCount}/${criteriaList.length}`;
}

function appendQuickNote(text) {
  const input = document.getElementById('overall-note');
  if (!input) return;
  const cur = input.value.trim();
  input.value = cur ? `${cur}, ${text}` : text;
}

function resetTastingForm() {
  state.selectedTester = '';
  const noteEl = document.getElementById('overall-note');
  if (noteEl) noteEl.value = '';
  initTastingStateFromActive();
  renderTastingView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function submitTastingForm() {
  if (!state.activeSession) return;
  if (!state.selectedTester) {
    showToast('กรุณาเลือกชื่อผู้เทสก่อนบันทึก', 'error');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const criteriaList = state.activeSession.criteria || [];
  const incomplete = criteriaList.filter(c => !isCriteriaCompleted(c));
  if (incomplete.length > 0) {
    showToast(`กรุณากรอกให้ครบทุกด้าน (ยังไม่ครบ: ${incomplete[0].name})`, 'error');
    return;
  }

  const products = state.activeSession.products || [];
  const productMap = Object.fromEntries(products.map(p => [p.id, p.name]));
  const jarLabels = { too_weak: 'อ่อนไป', just_right: 'พอดี', too_strong: 'เข้มไป' };
  const overallNote = (document.getElementById('overall-note')?.value || '').trim();

  const formattedAnswers = criteriaList.map((c, idx) => {
    const ans = state.answers[c.id];
    let summary = '';
    if (c.type === 'ranking') {
      summary = ans.order.map((pid, r) => `${r + 1}.${productMap[pid] || pid}`).join(' > ');
    } else if (c.type === 'compare') {
      summary = ans.comparisons.map(p => {
        const wName = p.winner === 'TIE' ? 'เสมอ' : (productMap[p.winner] || p.winner);
        return `${productMap[p.a] || p.a} vs ${productMap[p.b] || p.b} → ${wName}`;
      }).join(' | ');
    } else if (c.type === 'rating') {
      summary = products.map(p => `${p.name}:${ans.scores[p.id]}`).join(', ');
    } else if (c.type === 'jar') {
      summary = products.map(p => `${p.name}:${jarLabels[ans.levels[p.id]] || '-'}`).join(', ');
    } else if (c.type === 'choice') {
      summary = ans.selected.map(pid => productMap[pid] || pid).join(', ');
    }

    return {
      criteria_id: c.id,
      criteria_name: c.name,
      criteria_type: c.type,
      answer_summary: summary,
      answer: ans,
      note: idx === 0 ? overallNote : ''
    };
  });

  const btn = document.getElementById('btn-submit-tasting');
  btn.disabled = true;
  btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>กำลังบันทึก...</span>';
  lucide.createIcons();

  try {
    await TeaAPI.submitResponse({
      session_id: state.activeSession.session_id,
      test_name: state.activeSession.test_name,
      test_date: state.activeSession.test_date,
      tester_name: state.selectedTester,
      overall_note: overallNote,
      answers: formattedAnswers
    });

    if (!state.submittedTesters.includes(state.selectedTester)) {
      state.submittedTesters.push(state.selectedTester);
    }

    document.getElementById('success-modal-detail').textContent =
      `บันทึกผลเทสของ "${state.selectedTester}" (${formattedAnswers.length} ด้าน) เรียบร้อยแล้ว`;
    document.getElementById('success-modal').classList.remove('hidden');
  } catch (err) {
    showToast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="send" class="w-4 h-4"></i><span>บันทึกผลเทส</span>';
    lucide.createIcons();
  }
}

function closeSuccessModalAndNext() {
  document.getElementById('success-modal').classList.add('hidden');
  resetTastingForm();
}

// =========================================================================
// TAB 2: หน้าตั้งค่า (ADMIN SETTINGS)
// =========================================================================

function loadEditorFromSession(session) {
  if (!session) {
    startNewSessionEditor(false);
    return;
  }
  state.editingSessionId = session.session_id;
  state.editorProducts = JSON.parse(JSON.stringify(session.products || []));
  state.editorCriteria = JSON.parse(JSON.stringify(session.criteria || []));

  const nameEl = document.getElementById('set-test-name');
  const dateEl = document.getElementById('set-test-date');
  const titleEl = document.getElementById('editor-mode-title');
  if (nameEl) nameEl.value = session.test_name || '';
  if (dateEl) dateEl.value = session.test_date || getTodayStr();
  if (titleEl) titleEl.textContent = 'แก้ไขการตั้งค่ารอบการเทสชา';
}

function startNewSessionEditor(renderNow = true) {
  state.editingSessionId = null;
  state.editorProducts = [
    { id: 'p1', name: 'ชา 1' },
    { id: 'p2', name: 'ชา 2' },
    { id: 'p3', name: 'ชา 3' }
  ];
  state.editorCriteria = [
    { id: 'c' + Date.now(), name: 'รสชาติโดยรวม', type: 'ranking', config: { maxRank: 3 } }
  ];

  const nameEl = document.getElementById('set-test-name');
  const dateEl = document.getElementById('set-test-date');
  const titleEl = document.getElementById('editor-mode-title');
  if (nameEl) nameEl.value = '';
  if (dateEl) dateEl.value = getTodayStr();
  if (titleEl) titleEl.textContent = 'สร้างรอบการเทสชาใหม่';

  if (renderNow) {
    renderSettingsView();
    showToast('พร้อมสร้างรอบการเทสใหม่แล้ว', 'info');
  }
}

function renderSettingsView() {
  renderEditorProducts();
  renderEditorCriteria();
  renderSessionsHistory();
  renderSettingsTesters();
  updateConnectionBadge();
  lucide.createIcons();
}

function addProductsFromInput() {
  const input = document.getElementById('new-product-input');
  const raw = (input.value || '').trim();
  if (!raw) return;

  const parts = raw.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
  parts.forEach((name, idx) => {
    state.editorProducts.push({
      id: 'p' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 99),
      name
    });
  });

  input.value = '';
  renderEditorProducts();
  renderEditorCriteria(); // อัปเดต dropdown คู่เปรียบเทียบ
}

function removeEditorProduct(id) {
  state.editorProducts = state.editorProducts.filter(p => p.id !== id);
  renderEditorProducts();
  renderEditorCriteria();
}

function renderEditorProducts() {
  const container = document.getElementById('settings-products-list');
  if (state.editorProducts.length === 0) {
    container.innerHTML = `<span class="text-xs text-gray-400">ยังไม่มีรายการสินค้า — พิมพ์ชื่อสั้นๆ ด้านบนแล้วกด "เพิ่มสินค้า"</span>`;
    return;
  }

  container.innerHTML = state.editorProducts.map((p, idx) => `
    <span class="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl bg-white border border-tea-200 text-sm font-semibold text-tea-800 shadow-2xs">
      <span class="text-xs text-tea-400">#${idx + 1}</span>
      <span>${escapeHtml(p.name)}</span>
      <button type="button" onclick="removeEditorProduct('${p.id}')" class="w-5 h-5 rounded-full hover:bg-red-100 text-gray-400 hover:text-red-600 flex items-center justify-center text-xs">✕</button>
    </span>
  `).join('');
}

function addCriteriaItem() {
  const defaultMax = Math.max(state.editorProducts.length, 5);
  state.editorCriteria.push({
    id: 'c' + Date.now() + '_' + Math.floor(Math.random() * 99),
    name: '',
    type: 'ranking',
    config: { maxRank: defaultMax }
  });
  renderEditorCriteria();
}

function removeCriteriaItem(idx) {
  state.editorCriteria.splice(idx, 1);
  renderEditorCriteria();
}

function updateCriteriaField(idx, field, value) {
  const item = state.editorCriteria[idx];
  if (!item) return;
  if (field === 'type') {
    item.type = value;
    if (value === 'ranking') {
      item.config = { maxRank: Math.max(state.editorProducts.length, 5) };
    } else if (value === 'compare') {
      const p = state.editorProducts;
      item.config = {
        pairs: p.length >= 2 ? [{ a: p[0].id, b: p[1].id }] : [],
        allowTie: false
      };
    } else if (value === 'rating') {
      item.config = { maxScore: 10 };
    } else if (value === 'choice') {
      item.config = { multiple: false };
    } else {
      item.config = {};
    }
    renderEditorCriteria();
  } else if (field === 'name') {
    item.name = value;
  }
}

function updateCriteriaConfig(idx, key, value) {
  const item = state.editorCriteria[idx];
  if (!item) return;
  if (!item.config) item.config = {};
  item.config[key] = value;
}

function addComparePair(criteriaIdx) {
  const item = state.editorCriteria[criteriaIdx];
  const p = state.editorProducts;
  if (p.length < 2) {
    showToast('กรุณาเพิ่มสินค้าอย่างน้อย 2 รายการก่อนจับคู่', 'error');
    return;
  }
  if (!item.config.pairs) item.config.pairs = [];
  item.config.pairs.push({ a: p[0].id, b: p[1].id });
  renderEditorCriteria();
}

function generateAllComparePairs(criteriaIdx) {
  const item = state.editorCriteria[criteriaIdx];
  const p = state.editorProducts;
  if (p.length < 2) {
    showToast('กรุณาเพิ่มสินค้าอย่างน้อย 2 รายการก่อนสร้างคู่', 'error');
    return;
  }
  const pairs = [];
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) {
      pairs.push({ a: p[i].id, b: p[j].id });
    }
  }
  item.config.pairs = pairs;
  renderEditorCriteria();
  showToast(`สร้างคู่เปรียบเทียบครบทั้งหมด ${pairs.length} คู่แล้ว`, 'success');
}

function updateComparePair(criteriaIdx, pairIdx, side, productId) {
  const item = state.editorCriteria[criteriaIdx];
  if (item && item.config && item.config.pairs && item.config.pairs[pairIdx]) {
    item.config.pairs[pairIdx][side] = productId;
  }
}

function removeComparePair(criteriaIdx, pairIdx) {
  const item = state.editorCriteria[criteriaIdx];
  if (item && item.config && item.config.pairs) {
    item.config.pairs.splice(pairIdx, 1);
    renderEditorCriteria();
  }
}

function renderEditorCriteria() {
  const container = document.getElementById('settings-criteria-list');
  if (state.editorCriteria.length === 0) {
    container.innerHTML = `<div class="p-4 text-center rounded-xl bg-cream-50 border border-dashed border-cream-300 text-xs text-gray-400">ยังไม่มีประเภทการเทส — กดปุ่ม "+ เพิ่มประเภทการเทส" ด้านบน</div>`;
    return;
  }

  const productOptions = (selectedId) =>
    state.editorProducts.map(p =>
      `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
    ).join('');

  container.innerHTML = state.editorCriteria.map((c, idx) => {
    const meta = CRITERIA_TYPES[c.type] || CRITERIA_TYPES.ranking;
    let extraConfigHtml = '';

    if (c.type === 'ranking') {
      const maxRank = Number(c.config?.maxRank) || Math.max(state.editorProducts.length, 5);
      extraConfigHtml = `
        <div class="mt-3 pt-3 border-t border-cream-200 flex flex-wrap items-center gap-3 text-xs text-gray-600">
          <label class="flex items-center gap-2">
            <span>จำนวนอันดับที่ต้องเรียง (1–10):</span>
            <input
              type="number" min="2" max="10" value="${maxRank}"
              onchange="updateCriteriaConfig(${idx}, 'maxRank', Number(this.value))"
              class="w-16 rounded-lg border border-cream-300 bg-white px-2 py-1 text-center font-bold"
            />
          </label>
          <span class="text-gray-400">(จะจำกัดไม่เกินจำนวนสินค้าที่มี)</span>
        </div>
      `;
    } else if (c.type === 'compare') {
      const pairs = (c.config && c.config.pairs) || [];
      const allowTie = Boolean(c.config?.allowTie);
      extraConfigHtml = `
        <div class="mt-3 pt-3 border-t border-cream-200 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-semibold text-gray-600">กำหนดคู่เปรียบเทียบ (${pairs.length} คู่):</span>
            <div class="flex items-center gap-2">
              <button type="button" onclick="addComparePair(${idx})" class="tap-btn px-2.5 py-1 rounded-lg bg-white border border-tea-300 text-tea-700 text-xs font-semibold">+ เพิ่มคู่</button>
              <button type="button" onclick="generateAllComparePairs(${idx})" class="tap-btn px-2.5 py-1 rounded-lg bg-tea-50 border border-tea-200 text-tea-700 text-xs font-semibold">สร้างคู่ทั้งหมดอัตโนมัติ</button>
            </div>
          </div>
          <div class="space-y-1.5">
            ${pairs.map((pair, pIdx) => `
              <div class="flex items-center gap-2 bg-white p-2 rounded-lg border border-cream-200">
                <span class="text-xs text-gray-400 w-10">คู่ ${pIdx + 1}</span>
                <select onchange="updateComparePair(${idx}, ${pIdx}, 'a', this.value)" class="flex-1 rounded-lg border border-cream-300 px-2 py-1 text-xs font-semibold bg-cream-50">
                  ${productOptions(pair.a)}
                </select>
                <span class="text-xs font-bold text-gray-400">VS</span>
                <select onchange="updateComparePair(${idx}, ${pIdx}, 'b', this.value)" class="flex-1 rounded-lg border border-cream-300 px-2 py-1 text-xs font-semibold bg-cream-50">
                  ${productOptions(pair.b)}
                </select>
                <button type="button" onclick="removeComparePair(${idx}, ${pIdx})" class="text-gray-400 hover:text-red-500 px-1.5 text-xs">✕</button>
              </div>
            `).join('')}
          </div>
          <label class="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer pt-1">
            <input type="checkbox" ${allowTie ? 'checked' : ''} onchange="updateCriteriaConfig(${idx}, 'allowTie', this.checked)" class="accent-tea-600" />
            อนุญาตให้เลือก "เสมอกัน" ได้
          </label>
        </div>
      `;
    } else if (c.type === 'rating') {
      const maxScore = Number(c.config?.maxScore) || 10;
      extraConfigHtml = `
        <div class="mt-3 pt-3 border-t border-cream-200 flex items-center gap-3 text-xs text-gray-600">
          <span>สเกลคะแนน:</span>
          <label class="inline-flex items-center gap-1 cursor-pointer">
            <input type="radio" name="rating-scale-${idx}" value="5" ${maxScore === 5 ? 'checked' : ''} onchange="updateCriteriaConfig(${idx}, 'maxScore', 5)" class="accent-tea-600" />
            1–5 คะแนน
          </label>
          <label class="inline-flex items-center gap-1 cursor-pointer">
            <input type="radio" name="rating-scale-${idx}" value="10" ${maxScore === 10 ? 'checked' : ''} onchange="updateCriteriaConfig(${idx}, 'maxScore', 10)" class="accent-tea-600" />
            1–10 คะแนน
          </label>
        </div>
      `;
    } else if (c.type === 'choice') {
      const multiple = Boolean(c.config?.multiple);
      extraConfigHtml = `
        <div class="mt-3 pt-3 border-t border-cream-200 flex items-center gap-3 text-xs text-gray-600">
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" ${multiple ? 'checked' : ''} onchange="updateCriteriaConfig(${idx}, 'multiple', this.checked)" class="accent-tea-600" />
            อนุญาตให้เลือกได้มากกว่า 1 รายการ
          </label>
        </div>
      `;
    }

    return `
      <div class="p-4 rounded-xl bg-cream-50 border border-cream-200">
        <div class="flex flex-wrap items-start gap-3">
          <span class="w-6 h-6 rounded-full bg-tea-600 text-white text-xs font-bold flex items-center justify-center mt-2 shrink-0">${idx + 1}</span>
          <div class="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-semibold text-gray-500 mb-1">ชื่อด้าน / ประเภทการเทส</label>
              <input
                type="text"
                value="${escapeAttr(c.name)}"
                placeholder="เช่น รสชาติ, กลิ่นหอม, สีของน้ำชา"
                oninput="updateCriteriaField(${idx}, 'name', this.value)"
                class="w-full rounded-xl border border-cream-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:border-tea-500"
              />
            </div>
            <div>
              <label class="block text-[11px] font-semibold text-gray-500 mb-1">รูปแบบการเก็บผล</label>
              <select
                onchange="updateCriteriaField(${idx}, 'type', this.value)"
                class="w-full rounded-xl border border-cream-300 bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:border-tea-500"
              >
                ${Object.entries(CRITERIA_TYPES).map(([k, v]) =>
                  `<option value="${k}" ${c.type === k ? 'selected' : ''}>${v.label}</option>`
                ).join('')}
              </select>
            </div>
          </div>
          <button
            type="button"
            onclick="removeCriteriaItem(${idx})"
            title="ลบประเภทนี้"
            class="tap-btn mt-6 p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
          >
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
        <p class="text-[11px] text-gray-500 mt-2 pl-9">${meta.desc}</p>
        <div class="pl-0 sm:pl-9">${extraConfigHtml}</div>
      </div>
    `;
  }).join('');

  lucide.createIcons();
}

async function saveCurrentSession() {
  const testName = (document.getElementById('set-test-name').value || '').trim();
  const testDate = document.getElementById('set-test-date').value || getTodayStr();
  const makeActive = document.getElementById('set-make-active').checked;

  if (!testName) {
    showToast('กรุณาตั้งชื่อการเทส', 'error');
    return;
  }
  if (state.editorProducts.length < 2) {
    showToast('กรุณาเพิ่มรายการสินค้าอย่างน้อย 2 รายการ', 'error');
    return;
  }
  if (state.editorCriteria.length === 0) {
    showToast('กรุณาเพิ่มประเภทการเทสอย่างน้อย 1 ด้าน', 'error');
    return;
  }
  const unnamed = state.editorCriteria.find(c => !(c.name || '').trim());
  if (unnamed) {
    showToast('กรุณากรอกชื่อประเภทการเทสให้ครบทุกข้อ', 'error');
    return;
  }

  const btn = document.getElementById('btn-save-session');
  btn.disabled = true;
  btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>กำลังบันทึก...</span>';
  lucide.createIcons();

  try {
    const payload = {
      session_id: state.editingSessionId,
      test_name: testName,
      test_date: testDate,
      status: makeActive ? 'active' : 'inactive',
      products: state.editorProducts,
      criteria: state.editorCriteria
    };

    const res = await TeaAPI.saveSession(payload);
    state.editingSessionId = res.session_id;
    showToast('บันทึกการตั้งค่ารอบเทสเรียบร้อย!', 'success');
    await loadInitialData();
    if (makeActive) {
      switchTab('tasting');
    }
  } catch (err) {
    showToast('บันทึกไม่สำเร็จ: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="save" class="w-4 h-4"></i><span>บันทึกการตั้งค่ารอบเทส</span>';
    lucide.createIcons();
  }
}

function renderSessionsHistory() {
  const container = document.getElementById('sessions-history-list');
  if (!state.sessions || state.sessions.length === 0) {
    container.innerHTML = `<p class="text-sm text-gray-400">ยังไม่มีรอบการเทสที่บันทึกไว้</p>`;
    return;
  }

  container.innerHTML = state.sessions.map(s => {
    const isActive = s.status === 'active';
    return `
      <div class="p-3.5 rounded-xl border ${isActive ? 'border-tea-500 bg-tea-50/50' : 'border-cream-200 bg-cream-50'} flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-sm text-gray-800">${escapeHtml(s.test_name)}</span>
            ${isActive ? '<span class="text-[11px] px-2 py-0.5 rounded-full bg-tea-600 text-white font-semibold">กำลังใช้งาน</span>' : ''}
          </div>
          <div class="text-xs text-gray-500 mt-0.5">
            วันที่ ${formatThaiDate(s.test_date)} · ${(s.products || []).length} สินค้า · ${(s.criteria || []).length} ด้าน
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          ${!isActive ? `
            <button type="button" onclick="activateSession('${s.session_id}')" class="tap-btn px-3 py-1.5 rounded-lg bg-tea-600 text-white text-xs font-semibold">เปิดใช้งาน</button>
          ` : ''}
          <button type="button" onclick="editSessionById('${s.session_id}')" class="tap-btn px-3 py-1.5 rounded-lg bg-white border border-cream-300 text-gray-700 text-xs font-semibold hover:bg-cream-100">แก้ไข</button>
          <button type="button" onclick="confirmDeleteSession('${s.session_id}')" class="tap-btn px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50">ลบ</button>
        </div>
      </div>
    `;
  }).join('');
}

function editSessionById(sessionId) {
  const s = state.sessions.find(item => item.session_id === sessionId);
  if (!s) return;
  loadEditorFromSession(s);
  renderSettingsView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  showToast(`โหลดรอบ "${s.test_name}" เพื่อแก้ไข`, 'info');
}

async function activateSession(sessionId) {
  try {
    await TeaAPI.setActiveSession(sessionId);
    showToast('เปลี่ยนรอบการเทสที่เปิดใช้งานแล้ว', 'success');
    await loadInitialData();
  } catch (err) {
    showToast('เปลี่ยนรอบไม่สำเร็จ: ' + err.message, 'error');
  }
}

async function confirmDeleteSession(sessionId) {
  if (!confirm('ยืนยันการลบรอบการเทสนี้? (ข้อมูลผลเทสเดิมในชีต Responses จะยังคงอยู่)')) return;
  try {
    await TeaAPI.deleteSession(sessionId);
    showToast('ลบรอบการเทสเรียบร้อย', 'success');
    await loadInitialData();
  } catch (err) {
    showToast('ลบไม่สำเร็จ: ' + err.message, 'error');
  }
}

function renderSettingsTesters() {
  const container = document.getElementById('settings-testers-pills');
  if (!state.testers.length) {
    container.innerHTML = `<span class="text-xs text-gray-400">ยังไม่มีรายชื่อผู้เทส</span>`;
    return;
  }
  container.innerHTML = state.testers.map(t => `
    <span class="px-2.5 py-1 rounded-lg bg-cream-100 border border-cream-200 text-xs font-medium text-gray-700">
      ${escapeHtml(t.name)}${t.department ? ` <span class="text-gray-400">(${escapeHtml(t.department)})</span>` : ''}
    </span>
  `).join('');
}

async function quickAddTester() {
  const nameEl = document.getElementById('quick-tester-name');
  const deptEl = document.getElementById('quick-tester-dept');
  const name = (nameEl.value || '').trim();
  const department = (deptEl.value || '').trim();
  if (!name) {
    showToast('กรุณากรอกชื่อผู้เทส', 'error');
    return;
  }
  try {
    const res = await TeaAPI.addTester({ name, department });
    state.testers = res.testers || state.testers;
    nameEl.value = '';
    deptEl.value = '';
    renderSettingsTesters();
    showToast(`เพิ่มผู้เทส "${name}" ลงชีต Testers แล้ว`, 'success');
  } catch (err) {
    showToast('เพิ่มผู้เทสไม่สำเร็จ: ' + err.message, 'error');
  }
}

function saveGasUrlSetting() {
  const url = (document.getElementById('gas-url-input').value || '').trim();
  if (url && !/^https:\/\/script\.google\.com\//.test(url)) {
    showToast('URL ต้องขึ้นต้นด้วย https://script.google.com/', 'error');
    return;
  }
  TeaAPI.setSavedApiUrl(url);
  updateConnectionBadge();
  updateDashboardLinks();
  loadInitialData();
  showToast(url ? 'บันทึก URL และกำลังเชื่อมต่อ Google Sheet...' : 'สลับเป็นโหมดทดลองใช้งานแล้ว', 'success');
}

function resetDemoData() {
  if (!confirm('รีเซ็ตข้อมูลทดลองทั้งหมดกลับเป็นค่าเริ่มต้น?')) return;
  TeaAPI.resetDemoDb();
  loadInitialData();
  showToast('รีเซ็ตข้อมูลทดลองเรียบร้อย', 'success');
}

// ====== Utilities ======
function formatThaiDate(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const y = Number(parts[0]) + 543;
  const m = months[Number(parts[1]) - 1] || parts[1];
  const d = Number(parts[2]);
  return `${d} ${m} ${y}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/\\/g, '\\\\');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const colorMap = {
    success: 'bg-emerald-700 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-tea-800 text-white'
  };
  el.className = `px-4 py-3 rounded-xl shadow-lg text-sm font-medium animate-fade-up ${colorMap[type] || colorMap.info}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s';
    setTimeout(() => el.remove(), 260);
  }, 3000);
}
