/**
 * Tea Sensory Lab - Executive Dashboard Logic
 */

let currentSessionId = '';
let expandedProjects = new Set();
let dashState = {
  sessions: [],
  activeSession: null,
  testers: [],
  responses: []
};
const DEFAULT_PROJECT_LABEL = 'ทั่วไป (ยังไม่ระบุ Project)';
let chartInstances = [];
let criteriaChartMap = {}; // idx -> Chart instance
let criteriaViewModes = {}; // criteriaId -> 'bar' | 'hbar' | 'table' | 'line' | 'doughnut' | 'stacked'
let productColorMap = {}; // productId -> hex color

function buildProductColorMap(products) {
  const map = {};
  (products || []).forEach((p, idx) => {
    map[p.id] = PALETTE[idx % PALETTE.length];
  });
  return map;
}

function getProductColor(productId) {
  return productColorMap[productId] || PALETTE[0];
}

function getProductShortName(p) {
  if (!p) return '';
  return (p.short_name && String(p.short_name).trim()) || (p.name && String(p.name).trim()) || (p.full_name && String(p.full_name).trim()) || p.id;
}

function getProductFullName(p) {
  if (!p) return '';
  return (p.full_name && String(p.full_name).trim()) || (p.name && String(p.name).trim()) || '';
}

const PALETTE = [
  '#2D5A3D', '#C88A3B', '#3B82F6', '#E11D48', '#8B5CF6',
  '#0D9488', '#EA580C', '#65A30D', '#0284C7', '#DB2777'
];

document.addEventListener('DOMContentLoaded', () => {
  updateBackLink();
  const params = new URLSearchParams(window.location.search);
  const initialSession = params.get('session') || '';
  initDashboard(initialSession);
});

function updateBackLink() {
  const apiUrl = TeaAPI.getApiUrl();
  const href = apiUrl ? `index.html?api=${encodeURIComponent(apiUrl)}` : 'index.html';
  const linkMobile = document.getElementById('back-to-form-link');
  if (linkMobile) linkMobile.href = href;
}

async function initDashboard(initialSessionId = '') {
  const treeLoading = document.getElementById('project-tree-loading');
  const treeList = document.getElementById('project-tree-list');
  if (treeLoading) treeLoading.classList.remove('hidden');
  if (treeList) treeList.classList.add('hidden');

  try {
    const data = await TeaAPI.getDashboard(initialSessionId || '');
    dashState.sessions = data.sessions || [];
    dashState.testers = data.testers || [];

    populateMonthFilter();
    if (treeLoading) treeLoading.classList.add('hidden');
    if (treeList) treeList.classList.remove('hidden');

    if (initialSessionId && dashState.sessions.some(s => s.session_id === initialSessionId)) {
      const target = dashState.sessions.find(s => s.session_id === initialSessionId);
      const projKey = getProjectGroupName(target);
      expandedProjects.add(projKey);
      currentSessionId = initialSessionId;
      dashState.activeSession = data.activeSession || target;
      dashState.responses = data.responses || [];
      renderProjectTree();
      showDetailViewOnMobile();
      renderSelectedSessionState();
    } else {
      currentSessionId = '';
      dashState.activeSession = null;
      dashState.responses = [];
      renderProjectTree();
      showSelectPrompt();
    }
    lucide.createIcons();
  } catch (err) {
    if (treeLoading) {
      treeLoading.innerHTML = `
        <div class="p-4 text-center">
          <p class="text-red-600 font-bold text-sm mb-2">โหลดข้อมูลไม่สำเร็จ</p>
          <p class="text-xs text-gray-500 mb-3">${escapeHtml(err.message)}</p>
          <button onclick="initDashboard()" class="px-4 py-2 rounded-xl bg-tea-600 text-white text-sm font-semibold">ลองใหม่</button>
        </div>
      `;
    }
  }
}

async function refreshCurrentView() {
  if (currentSessionId) {
    await selectSession(currentSessionId);
  } else {
    await initDashboard('');
  }
}

function getProjectGroupName(session) {
  return (session && session.project_name && String(session.project_name).trim()) || DEFAULT_PROJECT_LABEL;
}

function populateMonthFilter() {
  const sel = document.getElementById('filter-month');
  if (!sel) return;
  const currentVal = sel.value;
  const monthSet = new Set();
  dashState.sessions.forEach(s => {
    const d = String(s.test_date || '');
    if (/^\d{4}-\d{2}/.test(d)) {
      monthSet.add(d.slice(0, 7));
    }
  });
  const months = Array.from(monthSet).sort().reverse();
  const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  sel.innerHTML = `<option value="">ทุกเดือน</option>` + months.map(ym => {
    const [y, m] = ym.split('-');
    const label = `${thaiMonths[Number(m) - 1] || m} ${Number(y) + 543}`;
    return `<option value="${ym}" ${ym === currentVal ? 'selected' : ''}>${label}</option>`;
  }).join('');
}

function renderProjectTree() {
  const listEl = document.getElementById('project-tree-list');
  const countBadge = document.getElementById('sidebar-count-badge');
  if (!listEl) return;

  const query = (document.getElementById('filter-search')?.value || '').trim().toLowerCase();
  const monthFilter = document.getElementById('filter-month')?.value || '';

  const filtered = dashState.sessions.filter(s => {
    if (monthFilter && !String(s.test_date || '').startsWith(monthFilter)) return false;
    if (query) {
      const pName = getProjectGroupName(s).toLowerCase();
      const tName = String(s.test_name || '').toLowerCase();
      if (!pName.includes(query) && !tName.includes(query)) return false;
    }
    return true;
  });

  // จัดกลุ่มตาม Project หลัก
  const groupsMap = new Map();
  filtered.forEach(s => {
    const pName = getProjectGroupName(s);
    if (!groupsMap.has(pName)) groupsMap.set(pName, []);
    groupsMap.get(pName).push(s);
  });

  const groups = Array.from(groupsMap.entries());
  if (countBadge) countBadge.textContent = `${groups.length} Project · ${filtered.length} รอบ`;

  if (groups.length === 0) {
    listEl.innerHTML = `<div class="py-8 text-center text-sm text-gray-400">ไม่พบ Project หรือรอบการเทสที่ตรงกับตัวกรอง</div>`;
    return;
  }

  listEl.innerHTML = groups.map(([projName, items]) => {
    // ถ้ากำลังพิมพ์ค้นหา ให้ขยายอัตโนมัติเพื่อให้เห็นชื่อการเทสทันที
    const isExpanded = Boolean(query) || expandedProjects.has(projName);
    const hasActiveSelected = items.some(s => s.session_id === currentSessionId);

    return `
      <div class="rounded-xl border ${hasActiveSelected ? 'border-tea-500 bg-tea-50/30' : 'border-cream-200 bg-cream-50/60'} overflow-hidden">
        <button
          type="button"
          onclick="toggleProjectGroup('${escapeAttr(projName)}')"
          class="tap-btn w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-tea-50/70 transition-colors"
        >
          <div class="flex items-center gap-2 min-w-0">
            <i data-lucide="${isExpanded ? 'folder-open' : 'folder'}" class="w-4 h-4 text-tea-600 shrink-0"></i>
            <span class="font-bold text-sm sm:text-base text-tea-900 truncate">${escapeHtml(projName)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="text-xs px-2 py-0.5 rounded-full bg-white border border-cream-300 text-gray-600 font-semibold">${items.length}</span>
            <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4 text-gray-400"></i>
          </div>
        </button>

        ${isExpanded ? `
          <div class="border-t border-cream-200 bg-white divide-y divide-cream-100">
            ${items.map(s => {
              const isSelected = s.session_id === currentSessionId;
              return `
                <button
                  type="button"
                  onclick="selectSession('${escapeAttr(s.session_id)}')"
                  class="tap-btn w-full px-4 py-3 text-left transition-colors flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-tea-600 text-white'
                      : 'hover:bg-cream-50 text-gray-800'
                  }"
                >
                  <div class="min-w-0">
                    <div class="font-bold text-sm truncate">${escapeHtml(s.test_name)}</div>
                    <div class="text-xs mt-0.5 ${isSelected ? 'text-tea-100' : 'text-gray-400'}">
                      ${formatThaiDate(s.test_date)} · ${(s.products || []).length} สินค้า
                    </div>
                  </div>
                  <i data-lucide="chevron-right" class="w-4 h-4 shrink-0 ${isSelected ? 'text-white' : 'text-gray-300'}"></i>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  lucide.createIcons();
}

function toggleProjectGroup(projName) {
  if (expandedProjects.has(projName)) {
    expandedProjects.delete(projName);
  } else {
    expandedProjects.add(projName);
  }
  renderProjectTree();
}

function showMobileProjectList() {
  const sidebar = document.getElementById('project-sidebar');
  const detail = document.getElementById('detail-panel');
  if (sidebar) sidebar.classList.remove('hidden');
  if (detail) {
    detail.classList.add('hidden');
    detail.classList.add('lg:block');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showDetailViewOnMobile() {
  const sidebar = document.getElementById('project-sidebar');
  const detail = document.getElementById('detail-panel');
  if (sidebar) {
    sidebar.classList.add('hidden');
    sidebar.classList.add('lg:block');
  }
  if (detail) detail.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showSelectPrompt() {
  document.getElementById('dash-select-prompt')?.classList.remove('hidden');
  document.getElementById('dash-loading')?.classList.add('hidden');
  document.getElementById('dash-content')?.classList.add('hidden');
  document.getElementById('dash-empty')?.classList.add('hidden');
  document.getElementById('btn-export-csv')?.classList.add('hidden');
  document.getElementById('btn-print')?.classList.add('hidden');
}

async function selectSession(sessionId) {
  currentSessionId = sessionId;
  renderProjectTree();
  showDetailViewOnMobile();

  document.getElementById('dash-select-prompt')?.classList.add('hidden');
  document.getElementById('dash-loading')?.classList.remove('hidden');
  document.getElementById('dash-content')?.classList.add('hidden');
  document.getElementById('dash-empty')?.classList.add('hidden');

  try {
    const data = await TeaAPI.getDashboard(sessionId);
    dashState.sessions = data.sessions || dashState.sessions;
    dashState.activeSession = data.activeSession || null;
    dashState.testers = data.testers || dashState.testers;
    dashState.responses = data.responses || [];
    renderSelectedSessionState();
  } catch (err) {
    document.getElementById('dash-loading').innerHTML = `
      <div class="max-w-md mx-auto bg-white rounded-2xl border border-red-200 p-6">
        <p class="text-red-600 font-bold mb-1">โหลดข้อมูลไม่สำเร็จ</p>
        <p class="text-xs text-gray-500 mb-4">${escapeHtml(err.message)}</p>
        <button onclick="selectSession('${escapeAttr(sessionId)}')" class="px-4 py-2 rounded-xl bg-tea-600 text-white text-sm font-semibold">ลองใหม่</button>
      </div>
    `;
  }
}

function renderSelectedSessionState() {
  document.getElementById('dash-loading')?.classList.add('hidden');

  if (!dashState.activeSession || dashState.responses.length === 0) {
    document.getElementById('dash-empty')?.classList.remove('hidden');
    const titleEl = document.getElementById('dash-empty-title');
    if (titleEl && dashState.activeSession) {
      titleEl.textContent = `"${dashState.activeSession.test_name}" ยังไม่มีข้อมูลผลเทส`;
    }
    document.getElementById('btn-export-csv')?.classList.add('hidden');
    document.getElementById('btn-print')?.classList.add('hidden');
    lucide.createIcons();
    return;
  }

  document.getElementById('dash-content')?.classList.remove('hidden');
  document.getElementById('btn-export-csv')?.classList.remove('hidden');
  document.getElementById('btn-print')?.classList.remove('hidden');
  renderDashboard();
  lucide.createIcons();
}

function destroyAllCharts() {
  chartInstances.forEach(c => { try { c.destroy(); } catch (e) {} });
  chartInstances = [];
  Object.values(criteriaChartMap).forEach(c => { try { c.destroy(); } catch (e) {} });
  criteriaChartMap = {};
}

// =========================================================================
// ANALYTICS ENGINE
// =========================================================================

function computeAnalytics(session, responses) {
  const products = session.products || [];
  const criteria = session.criteria || [];
  const productMap = Object.fromEntries(products.map(p => [p.id, p]));

  // จัดกลุ่มตาม submission_id (แต่ละครั้งที่ผู้เทสกดส่ง)
  const submissionsMap = new Map();
  responses.forEach(r => {
    const key = r.submission_id || `${r.tester_name}_${r.timestamp}`;
    if (!submissionsMap.has(key)) {
      submissionsMap.set(key, {
        submission_id: key,
        timestamp: r.timestamp,
        tester_name: r.tester_name,
        note: r.note || '',
        byCriteria: {}
      });
    }
    const sub = submissionsMap.get(key);
    if (!sub.note && r.note) sub.note = r.note;
    sub.byCriteria[r.criteria_id] = r;
  });
  const submissions = Array.from(submissionsMap.values()).sort((a, b) =>
    String(b.timestamp).localeCompare(String(a.timestamp))
  );

  // วิเคราะห์ทีละด้าน (criteria)
  const criteriaStats = criteria.map(c => {
    const rows = responses.filter(r => r.criteria_id === c.id);
    const stat = {
      criteria: c,
      responseCount: rows.length,
      productNormalizedScores: {}, // productId -> 0..100
      details: {}
    };

    if (c.type === 'ranking') {
      const n = products.length;
      const statsByProd = {};
      products.forEach(p => {
        statsByProd[p.id] = { totalPoints: 0, rankSum: 0, rankCount: 0, firstPlaceCount: 0 };
      });
      rows.forEach(r => {
        const order = (r.answer && Array.isArray(r.answer.order)) ? r.answer.order : [];
        order.forEach((pid, idx) => {
          if (!statsByProd[pid]) return;
          const pts = Math.max(n - idx, 1);
          statsByProd[pid].totalPoints += pts;
          statsByProd[pid].rankSum += (idx + 1);
          statsByProd[pid].rankCount += 1;
          if (idx === 0) statsByProd[pid].firstPlaceCount += 1;
        });
      });
      const maxPossible = Math.max(rows.length * n, 1);
      products.forEach(p => {
        const s = statsByProd[p.id];
        s.avgRank = s.rankCount > 0 ? (s.rankSum / s.rankCount) : null;
        stat.productNormalizedScores[p.id] = (s.totalPoints / maxPossible) * 100;
      });
      stat.details = statsByProd;
    }

    else if (c.type === 'compare') {
      const statsByProd = {};
      products.forEach(p => {
        statsByProd[p.id] = { wins: 0, ties: 0, matches: 0, winRate: 0 };
      });
      const pairMap = {};

      rows.forEach(r => {
        const comps = (r.answer && Array.isArray(r.answer.comparisons)) ? r.answer.comparisons : [];
        comps.forEach(comp => {
          const { a, b, winner } = comp;
          if (!a || !b) return;
          const pairKey = `${a}__VS__${b}`;
          if (!pairMap[pairKey]) {
            pairMap[pairKey] = { a, b, aWins: 0, bWins: 0, ties: 0, total: 0 };
          }
          pairMap[pairKey].total += 1;
          if (statsByProd[a]) statsByProd[a].matches += 1;
          if (statsByProd[b]) statsByProd[b].matches += 1;

          if (winner === a) {
            pairMap[pairKey].aWins += 1;
            if (statsByProd[a]) statsByProd[a].wins += 1;
          } else if (winner === b) {
            pairMap[pairKey].bWins += 1;
            if (statsByProd[b]) statsByProd[b].wins += 1;
          } else if (winner === 'TIE') {
            pairMap[pairKey].ties += 1;
            if (statsByProd[a]) statsByProd[a].ties += 1;
            if (statsByProd[b]) statsByProd[b].ties += 1;
          }
        });
      });

      products.forEach(p => {
        const s = statsByProd[p.id];
        if (s.matches > 0) {
          s.winRate = ((s.wins + s.ties * 0.5) / s.matches) * 100;
          stat.productNormalizedScores[p.id] = s.winRate;
        }
      });
      stat.details = { byProduct: statsByProd, pairs: Object.values(pairMap) };
    }

    else if (c.type === 'rating') {
      const maxScore = Number(c.config?.maxScore) || 10;
      const statsByProd = {};
      products.forEach(p => {
        statsByProd[p.id] = { sum: 0, count: 0, min: null, max: null, avg: 0 };
      });
      rows.forEach(r => {
        const scores = (r.answer && r.answer.scores) ? r.answer.scores : {};
        Object.entries(scores).forEach(([pid, val]) => {
          const num = Number(val);
          if (!statsByProd[pid] || isNaN(num)) return;
          const s = statsByProd[pid];
          s.sum += num;
          s.count += 1;
          s.min = s.min === null ? num : Math.min(s.min, num);
          s.max = s.max === null ? num : Math.max(s.max, num);
        });
      });
      products.forEach(p => {
        const s = statsByProd[p.id];
        s.avg = s.count > 0 ? (s.sum / s.count) : 0;
        if (s.count > 0) {
          stat.productNormalizedScores[p.id] = (s.avg / maxScore) * 100;
        }
      });
      stat.details = { maxScore, byProduct: statsByProd };
    }

    else if (c.type === 'jar') {
      const statsByProd = {};
      products.forEach(p => {
        statsByProd[p.id] = { too_weak: 0, just_right: 0, too_strong: 0, total: 0, jarPct: 0 };
      });
      rows.forEach(r => {
        const levels = (r.answer && r.answer.levels) ? r.answer.levels : {};
        Object.entries(levels).forEach(([pid, lvl]) => {
          if (!statsByProd[pid] || !['too_weak', 'just_right', 'too_strong'].includes(lvl)) return;
          statsByProd[pid][lvl] += 1;
          statsByProd[pid].total += 1;
        });
      });
      products.forEach(p => {
        const s = statsByProd[p.id];
        s.jarPct = s.total > 0 ? (s.just_right / s.total) * 100 : 0;
        if (s.total > 0) {
          stat.productNormalizedScores[p.id] = s.jarPct;
        }
      });
      stat.details = statsByProd;
    }

    else if (c.type === 'choice') {
      const statsByProd = {};
      products.forEach(p => {
        statsByProd[p.id] = { votes: 0, pct: 0 };
      });
      let totalSelections = 0;
      rows.forEach(r => {
        const sel = (r.answer && Array.isArray(r.answer.selected)) ? r.answer.selected : [];
        sel.forEach(pid => {
          if (statsByProd[pid]) {
            statsByProd[pid].votes += 1;
            totalSelections += 1;
          }
        });
      });
      const denom = Math.max(rows.length, 1);
      products.forEach(p => {
        const s = statsByProd[p.id];
        s.pct = (s.votes / denom) * 100;
        stat.productNormalizedScores[p.id] = s.pct;
      });
      stat.details = { totalSelections, byProduct: statsByProd };
    }

    return stat;
  });

  // คำนวณคะแนนภาพรวม (Overall Composite Score 0-100)
  const leaderboard = products.map(p => {
    const scores = [];
    const highlights = [];
    criteriaStats.forEach(cs => {
      const sc = cs.productNormalizedScores[p.id];
      if (typeof sc === 'number' && !isNaN(sc)) {
        scores.push(sc);
        highlights.push({ name: cs.criteria.name, score: sc });
      }
    });
    const overall = scores.length > 0 ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    highlights.sort((a, b) => b.score - a.score);
    return {
      product: p,
      overallScore: overall,
      topAspect: highlights[0] || null
    };
  }).sort((a, b) => b.overallScore - a.overallScore);

  const uniqueTesters = Array.from(new Set(submissions.map(s => s.tester_name)));

  return {
    productMap,
    submissions,
    uniqueTesters,
    criteriaStats,
    leaderboard
  };
}

// =========================================================================
// RENDERERS
// =========================================================================

function renderDashboard() {
  destroyAllCharts();
  const session = dashState.activeSession;
  productColorMap = buildProductColorMap(session.products || []);
  const analytics = computeAnalytics(session, dashState.responses);

  // Header & Mode Badge
  document.getElementById('dash-session-title').textContent = session.test_name;
  const projBadge = document.getElementById('dash-project-badge');
  if (projBadge) {
    if (session.project_name) {
      projBadge.textContent = session.project_name;
      projBadge.classList.remove('hidden');
    } else {
      projBadge.classList.add('hidden');
    }
  }
  document.getElementById('dash-session-meta').textContent =
    `วันที่ทดสอบ: ${formatThaiDate(session.test_date)} · จำนวนการส่งผลทั้งหมด ${analytics.submissions.length} ครั้ง`;
  document.getElementById('dash-last-updated').textContent =
    `อัปเดตล่าสุด: ${new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`;

  const modeBadge = document.getElementById('dash-mode-badge');
  if (TeaAPI.isDemoMode()) {
    modeBadge.className = 'text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold';
    modeBadge.textContent = 'โหมดทดลอง';
  } else {
    modeBadge.className = 'text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold';
    modeBadge.textContent = 'Live Google Sheet';
  }

  // KPIs
  document.getElementById('kpi-testers').textContent = analytics.uniqueTesters.length;
  document.getElementById('kpi-testers-sub').textContent =
    dashState.testers.length ? `/ ${dashState.testers.length} คน` : 'คน';
  document.getElementById('kpi-products').textContent = (session.products || []).length;
  document.getElementById('kpi-criteria').textContent = (session.criteria || []).length;

  const winner = analytics.leaderboard[0];
  document.getElementById('kpi-winner').textContent = winner ? getProductShortName(winner.product) : '-';
  document.getElementById('kpi-winner-score').textContent =
    winner ? `คะแนนรวม ${winner.overallScore.toFixed(1)} / 100` : '-';

  // Product Legend Block (รูปภาพ + ชื่อเรียกสั้นๆ + ชื่อเต็ม)
  const legendGrid = document.getElementById('product-legend-grid');
  if (legendGrid) {
    legendGrid.innerHTML = (session.products || []).map(p => {
      const shortName = getProductShortName(p);
      const fullName = getProductFullName(p);
      const color = getProductColor(p.id);
      const imgUrl = p.image_url || '';
      return `
        <div class="flex items-center gap-3 p-2.5 rounded-xl bg-cream-50 border border-cream-200">
          ${imgUrl ? `
            <img
              src="${escapeAttr(imgUrl)}"
              alt="${escapeAttr(shortName)}"
              onclick="openDashImageModal('${escapeAttr(imgUrl)}', '${escapeAttr(shortName + (fullName && fullName !== shortName ? ' — ' + fullName : ''))}')"
              class="w-14 h-14 rounded-xl object-cover shrink-0 border-2 cursor-pointer hover:opacity-90 transition-opacity"
              style="border-color:${color}"
            />
          ` : ''}
          <div class="min-w-0 flex-1">
            <span class="inline-block px-2.5 py-0.5 rounded-lg text-white text-sm font-bold mb-1" style="background:${color}">
              ${escapeHtml(shortName)}
            </span>
            <div class="text-sm font-medium text-gray-800 break-words leading-snug">
              ${escapeHtml(fullName || shortName)}
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Leaderboard Table
  const tbody = document.getElementById('leaderboard-tbody');
  const medals = ['🥇', '🥈', '🥉'];
  tbody.innerHTML = analytics.leaderboard.map((item, idx) => {
    const shortName = getProductShortName(item.product);
    const fullName = getProductFullName(item.product);
    const color = getProductColor(item.product.id);
    const imgUrl = item.product.image_url || '';
    return `
      <tr class="hover:bg-cream-50">
        <td class="py-3 px-2 text-center font-bold text-base">${medals[idx] || (idx + 1)}</td>
        <td class="py-3 px-2">
          <div class="flex items-center gap-2">
            ${imgUrl ? `
              <img
                src="${escapeAttr(imgUrl)}"
                alt=""
                onclick="openDashImageModal('${escapeAttr(imgUrl)}', '${escapeAttr(shortName + (fullName && fullName !== shortName ? ' — ' + fullName : ''))}')"
                class="w-9 h-9 rounded-lg object-cover shrink-0 border cursor-pointer"
                style="border-color:${color}"
              />
            ` : `<span class="w-3 h-3 rounded-full shrink-0" style="background:${color}"></span>`}
            <div class="min-w-0">
              <div class="font-bold text-gray-800 truncate">${escapeHtml(shortName)}</div>
              ${fullName && fullName !== shortName ? `<div class="text-xs text-gray-400 truncate">${escapeHtml(fullName)}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="py-3 px-2">
          <div class="flex items-center gap-2">
            <div class="flex-1 h-2.5 rounded-full bg-cream-200 overflow-hidden max-w-[140px]">
              <div class="h-full rounded-full" style="width:${Math.min(item.overallScore, 100).toFixed(1)}%;background:${color}"></div>
            </div>
            <span class="font-bold text-tea-800 w-10 text-right">${item.overallScore.toFixed(1)}</span>
          </div>
        </td>
        <td class="py-3 px-2 text-xs text-gray-500 hidden sm:table-cell">
          ${item.topAspect ? `เด่นด้าน: <strong class="text-tea-700">${escapeHtml(item.topAspect.name)}</strong> (${item.topAspect.score.toFixed(0)}%)` : '-'}
        </td>
      </tr>
    `;
  }).join('');

  // Overall Bar Chart
  const overallCtx = document.getElementById('overall-chart').getContext('2d');
  chartInstances.push(new Chart(overallCtx, {
    type: 'bar',
    data: {
      labels: analytics.leaderboard.map(i => getProductShortName(i.product)),
      datasets: [{
        label: 'คะแนนรวม (เต็ม 100)',
        data: analytics.leaderboard.map(i => Number(i.overallScore.toFixed(1))),
        backgroundColor: analytics.leaderboard.map(i => getProductColor(i.product.id)),
        borderRadius: 8,
        maxBarThickness: 44
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, max: 100, grid: { color: '#F0EDE5' } },
        x: { grid: { display: false } }
      }
    }
  }));

  // Per-Criteria Cards
  window._latestAnalytics = analytics;
  renderCriteriaBreakdown(session, analytics);

  // Voter Filter & Table
  const voterSel = document.getElementById('voter-filter-select');
  voterSel.innerHTML = `<option value="">ผู้เทสทุกคน (${analytics.uniqueTesters.length} คน)</option>` +
    analytics.uniqueTesters.map(name => `<option value="${escapeAttr(name)}">${escapeHtml(name)}</option>`).join('');

  renderVoterTable();
}

function getDefaultChartMode(criteriaType) {
  return criteriaType === 'jar' ? 'stacked' : 'bar';
}

function getChartModeOptions(criteriaType) {
  if (criteriaType === 'jar') {
    return [
      { value: 'stacked', label: 'กราฟแท่งซ้อน' },
      { value: 'bar', label: 'กราฟแท่งแยกกลุ่ม' },
      { value: 'table', label: 'ตารางเรียงลำดับ' }
    ];
  }
  return [
    { value: 'bar', label: 'กราฟแท่งแนวตั้ง' },
    { value: 'hbar', label: 'กราฟแท่งแนวนอน' },
    { value: 'doughnut', label: 'กราฟวงกลม' },
    { value: 'table', label: 'ตารางเรียงลำดับ' },
    { value: 'line', label: 'กราฟเส้น' }
  ];
}

function renderCriteriaBreakdown(session, analytics) {
  const grid = document.getElementById('criteria-breakdown-grid');
  const products = session.products || [];
  const productMap = analytics.productMap;

  const typeLabelMap = {
    ranking: 'เรียงลำดับ',
    compare: 'เปรียบเทียบคู่',
    rating: 'ให้คะแนน',
    jar: 'ระดับความพอดี (JAR)',
    choice: 'เลือกตัวที่ชอบ'
  };

  grid.innerHTML = analytics.criteriaStats.map((cs, idx) => {
    const c = cs.criteria;
    const mode = criteriaViewModes[c.id] || getDefaultChartMode(c.type);
    const modeOpts = getChartModeOptions(c.type);
    let extraDetailHtml = '';

    if (c.type === 'ranking') {
      const sorted = [...products].sort((a, b) => cs.details[b.id].totalPoints - cs.details[a.id].totalPoints);
      extraDetailHtml = `
        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-xs sm:text-sm text-left">
            <thead class="text-gray-400 border-b border-cream-200">
              <tr>
                <th class="py-1.5">สินค้า</th>
                <th class="py-1.5 text-center">อันดับเฉลี่ย</th>
                <th class="py-1.5 text-center">ได้อันดับ 1</th>
                <th class="py-1.5 text-right">คะแนนรวม</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-cream-100">
              ${sorted.map(p => {
                const s = cs.details[p.id];
                const color = getProductColor(p.id);
                return `
                  <tr>
                    <td class="py-1.5 font-semibold text-gray-800">
                      <span class="inline-flex items-center gap-1.5">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                        <span>${escapeHtml(getProductShortName(p))}</span>
                      </span>
                    </td>
                    <td class="py-1.5 text-center">${s.avgRank ? s.avgRank.toFixed(2) : '-'}</td>
                    <td class="py-1.5 text-center font-bold text-amber-600">${s.firstPlaceCount} ครั้ง</td>
                    <td class="py-1.5 text-right font-bold text-tea-700">${s.totalPoints}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (c.type === 'compare') {
      const pairs = cs.details.pairs || [];
      extraDetailHtml = `
        <div class="mt-3 space-y-2">
          <div class="text-xs font-bold text-gray-600">สรุปผลรายคู่ (Head-to-Head):</div>
          ${pairs.map(pr => {
            const nameA = getProductShortName(productMap[pr.a]) || pr.a;
            const nameB = getProductShortName(productMap[pr.b]) || pr.b;
            const colorA = getProductColor(pr.a);
            const colorB = getProductColor(pr.b);
            const pctA = pr.total > 0 ? Math.round((pr.aWins / pr.total) * 100) : 0;
            const pctB = pr.total > 0 ? Math.round((pr.bWins / pr.total) * 100) : 0;
            return `
              <div class="p-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs sm:text-sm">
                <div class="flex justify-between font-bold mb-1 gap-2">
                  <span class="inline-flex items-center gap-1.5 ${pr.aWins >= pr.bWins ? 'text-gray-900' : 'text-gray-500'}">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${colorA}"></span>
                    ${escapeHtml(nameA)} (${pr.aWins} โหวต · ${pctA}%)
                  </span>
                  <span class="inline-flex items-center gap-1.5 ${pr.bWins >= pr.aWins ? 'text-gray-900' : 'text-gray-500'}">
                    ${escapeHtml(nameB)} (${pr.bWins} โหวต · ${pctB}%)
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${colorB}"></span>
                  </span>
                </div>
                <div class="h-2.5 rounded-full bg-cream-200 overflow-hidden flex">
                  <div class="h-full" style="width:${pctA}%;background:${colorA}"></div>
                  <div class="bg-gray-300 h-full" style="width:${100 - pctA - pctB}%"></div>
                  <div class="h-full" style="width:${pctB}%;background:${colorB}"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else if (c.type === 'rating') {
      const sorted = [...products].sort((a, b) => cs.details.byProduct[b.id].avg - cs.details.byProduct[a.id].avg);
      extraDetailHtml = `
        <div class="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
          ${sorted.map(p => {
            const s = cs.details.byProduct[p.id];
            const color = getProductColor(p.id);
            return `
              <div class="p-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs">
                <div class="font-bold text-gray-800 truncate flex items-center gap-1.5">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                  <span class="truncate">${escapeHtml(getProductShortName(p))}</span>
                </div>
                <div class="font-bold text-sm mt-0.5" style="color:${color}">${s.avg.toFixed(2)} <span class="text-[11px] text-gray-400 font-normal">/ ${cs.details.maxScore}</span></div>
                <div class="text-[11px] text-gray-400">ต่ำสุด ${s.min ?? '-'} · สูงสุด ${s.max ?? '-'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="bg-white rounded-2xl border border-cream-200 shadow-sm p-4 sm:p-5 print-break-inside">
        <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            <h4 class="font-bold text-gray-800 text-base">${idx + 1}. ${escapeHtml(c.name)}</h4>
            <p class="text-xs text-gray-400">${typeLabelMap[c.type] || c.type} · ผู้ตอบ ${cs.responseCount} คน</p>
          </div>
          <select
            onchange="changeCriteriaChartMode(${idx}, '${c.id}', this.value)"
            class="no-print rounded-xl border border-cream-300 bg-cream-50 px-2.5 py-1.5 text-xs font-bold text-tea-800 focus:outline-none focus:border-tea-500"
          >
            ${modeOpts.map(o => `<option value="${o.value}" ${mode === o.value ? 'selected' : ''}>${o.label}</option>`).join('')}
          </select>
        </div>
        <div id="criteria-viz-${idx}" class="min-h-[224px] relative"></div>
        ${extraDetailHtml}
      </div>
    `;
  }).join('');

  analytics.criteriaStats.forEach((cs, idx) => {
    renderSingleCriteriaViz(idx, cs, products);
  });
}

function changeCriteriaChartMode(idx, criteriaId, mode) {
  criteriaViewModes[criteriaId] = mode;
  const analytics = window._latestAnalytics;
  const session = dashState.activeSession;
  if (!analytics || !session) return;
  const cs = analytics.criteriaStats[idx];
  if (!cs) return;
  renderSingleCriteriaViz(idx, cs, session.products || []);
}

function renderSingleCriteriaViz(idx, cs, products) {
  const container = document.getElementById(`criteria-viz-${idx}`);
  if (!container) return;

  if (criteriaChartMap[idx]) {
    try { criteriaChartMap[idx].destroy(); } catch (e) {}
    delete criteriaChartMap[idx];
  }

  const c = cs.criteria;
  const mode = criteriaViewModes[c.id] || getDefaultChartMode(c.type);

  // โหมดตารางเรียงลำดับ
  if (mode === 'table') {
    container.innerHTML = buildCriteriaRankedTableHtml(cs, products);
    return;
  }

  // โหมดกราฟ Chart.js
  container.innerHTML = `<div class="h-56 relative"><canvas id="criteria-chart-${idx}"></canvas></div>`;
  const canvas = document.getElementById(`criteria-chart-${idx}`);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const labels = products.map(p => getProductShortName(p));

  if (c.type === 'jar') {
    const weakData = products.map(p => {
      const s = cs.details[p.id];
      return s.total > 0 ? Number(((s.too_weak / s.total) * 100).toFixed(1)) : 0;
    });
    const okData = products.map(p => {
      const s = cs.details[p.id];
      return s.total > 0 ? Number(((s.just_right / s.total) * 100).toFixed(1)) : 0;
    });
    const strongData = products.map(p => {
      const s = cs.details[p.id];
      return s.total > 0 ? Number(((s.too_strong / s.total) * 100).toFixed(1)) : 0;
    });

    const isStacked = mode === 'stacked';
    criteriaChartMap[idx] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'อ่อนไป (%)', data: weakData, backgroundColor: '#38BDF8', borderRadius: isStacked ? 0 : 4 },
          { label: 'พอดี (%)', data: okData, backgroundColor: '#10B981', borderRadius: isStacked ? 0 : 4 },
          { label: 'เข้มไป (%)', data: strongData, backgroundColor: '#F97316', borderRadius: isStacked ? 0 : 4 }
        ]
      },
      options: {
        indexAxis: isStacked ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: isStacked, max: isStacked ? 100 : undefined, grid: { color: '#F0EDE5' } },
          y: { stacked: isStacked, beginAtZero: true, max: isStacked ? undefined : 100, grid: { color: '#F0EDE5' } }
        },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
      }
    });
    return;
  }

  // Ranking / Compare / Rating / Choice
  let items = products.map(p => {
    let val = 0;
    if (c.type === 'ranking') val = cs.details[p.id].totalPoints;
    else if (c.type === 'compare') val = Number(cs.details.byProduct[p.id].winRate.toFixed(1));
    else if (c.type === 'rating') val = Number(cs.details.byProduct[p.id].avg.toFixed(2));
    else if (c.type === 'choice') val = cs.details.byProduct[p.id].votes;
    return {
      id: p.id,
      label: getProductShortName(p),
      value: val,
      color: getProductColor(p.id)
    };
  });

  // เรียงจากมากไปน้อยให้ดูง่าย
  items.sort((a, b) => b.value - a.value);

  let yMax = undefined;
  let datasetLabel = '';
  if (c.type === 'ranking') datasetLabel = 'คะแนนอันดับ';
  else if (c.type === 'compare') { datasetLabel = 'อัตราชนะ (%)'; yMax = 100; }
  else if (c.type === 'rating') { datasetLabel = `คะแนนเฉลี่ย (เต็ม ${cs.details.maxScore})`; yMax = cs.details.maxScore; }
  else if (c.type === 'choice') datasetLabel = 'จำนวนโหวต';

  if (mode === 'doughnut') {
    criteriaChartMap[idx] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: items.map(i => i.label),
        datasets: [{
          label: datasetLabel,
          data: items.map(i => i.value),
          backgroundColor: items.map(i => i.color),
          borderWidth: 2,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 12, font: { size: 12 } } }
        }
      }
    });
    return;
  }

  const isHorizontal = mode === 'hbar';
  const chartType = mode === 'line' ? 'line' : 'bar';

  criteriaChartMap[idx] = new Chart(ctx, {
    type: chartType,
    data: {
      labels: items.map(i => i.label),
      datasets: [{
        label: datasetLabel,
        data: items.map(i => i.value),
        backgroundColor: chartType === 'line' ? 'rgba(45,90,61,0.12)' : items.map(i => i.color),
        borderColor: chartType === 'line' ? '#2D5A3D' : undefined,
        pointBackgroundColor: chartType === 'line' ? items.map(i => i.color) : undefined,
        pointBorderColor: chartType === 'line' ? '#FFFFFF' : undefined,
        pointBorderWidth: chartType === 'line' ? 2 : 0,
        pointRadius: chartType === 'line' ? 6 : 0,
        borderWidth: chartType === 'line' ? 2.5 : 0,
        fill: chartType === 'line',
        tension: 0.3,
        borderRadius: chartType === 'bar' ? 6 : 0,
        maxBarThickness: 38
      }]
    },
    options: {
      indexAxis: isHorizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: isHorizontal, max: isHorizontal ? yMax : undefined, grid: { display: isHorizontal, color: '#F0EDE5' } },
        y: { beginAtZero: !isHorizontal, max: !isHorizontal ? yMax : undefined, grid: { display: !isHorizontal, color: '#F0EDE5' } }
      }
    }
  });
}

function buildCriteriaRankedTableHtml(cs, products) {
  const c = cs.criteria;
  const medals = ['🥇', '🥈', '🥉'];

  if (c.type === 'jar') {
    const sorted = [...products].sort((a, b) => cs.details[b.id].jarPct - cs.details[a.id].jarPct);
    return `
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-left">
          <thead class="text-xs text-gray-500 border-b border-cream-200">
            <tr>
              <th class="py-2 w-10 text-center">#</th>
              <th class="py-2">สินค้า</th>
              <th class="py-2 text-center text-sky-600">อ่อนไป</th>
              <th class="py-2 text-center text-emerald-600">พอดี</th>
              <th class="py-2 text-center text-orange-600">เข้มไป</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-cream-100">
            ${sorted.map((p, i) => {
              const s = cs.details[p.id];
              const color = getProductColor(p.id);
              const pct = (n) => s.total > 0 ? Math.round((n / s.total) * 100) : 0;
              return `
                <tr>
                  <td class="py-2 text-center font-bold">${medals[i] || (i + 1)}</td>
                  <td class="py-2 font-bold text-gray-800">
                    <span class="inline-flex items-center gap-1.5">
                      <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                      <span>${escapeHtml(getProductShortName(p))}</span>
                    </span>
                  </td>
                  <td class="py-2 text-center">${pct(s.too_weak)}%</td>
                  <td class="py-2 text-center font-bold text-emerald-700">${pct(s.just_right)}%</td>
                  <td class="py-2 text-center">${pct(s.too_strong)}%</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  let rows = products.map(p => {
    let score = 0;
    let display = '';
    let maxVal = 100;
    if (c.type === 'ranking') {
      score = cs.details[p.id].totalPoints;
      display = `${score} คะแนน`;
      maxVal = Math.max(...products.map(x => cs.details[x.id].totalPoints), 1);
    } else if (c.type === 'compare') {
      score = cs.details.byProduct[p.id].winRate;
      display = `${score.toFixed(1)}% (${cs.details.byProduct[p.id].wins} ชนะ)`;
      maxVal = 100;
    } else if (c.type === 'rating') {
      score = cs.details.byProduct[p.id].avg;
      display = `${score.toFixed(2)} / ${cs.details.maxScore}`;
      maxVal = cs.details.maxScore;
    } else if (c.type === 'choice') {
      const s = cs.details.byProduct[p.id];
      score = s.votes;
      display = `${s.votes} โหวต (${s.pct.toFixed(0)}%)`;
      maxVal = Math.max(...products.map(x => cs.details.byProduct[x.id].votes), 1);
    }
    return { product: p, score, display, pct: Math.min((score / maxVal) * 100, 100) };
  }).sort((a, b) => b.score - a.score);

  return `
    <div class="overflow-x-auto">
      <table class="w-full text-sm text-left">
        <thead class="text-xs text-gray-500 border-b border-cream-200">
          <tr>
            <th class="py-2 w-10 text-center">#</th>
            <th class="py-2">สินค้า</th>
            <th class="py-2">สัดส่วน</th>
            <th class="py-2 text-right">ผลลัพธ์</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-cream-100">
          ${rows.map((r, i) => {
            const color = getProductColor(r.product.id);
            return `
              <tr>
                <td class="py-2.5 text-center font-bold">${medals[i] || (i + 1)}</td>
                <td class="py-2.5 font-bold text-gray-800">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                    <span>${escapeHtml(getProductShortName(r.product))}</span>
                  </span>
                </td>
                <td class="py-2.5 w-32">
                  <div class="h-2.5 rounded-full bg-cream-200 overflow-hidden">
                    <div class="h-full rounded-full" style="width:${r.pct.toFixed(1)}%;background:${color}"></div>
                  </div>
                </td>
                <td class="py-2.5 text-right font-bold text-tea-800 whitespace-nowrap">${escapeHtml(r.display)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderVoterTable() {
  const analytics = window._latestAnalytics;
  const session = dashState.activeSession;
  if (!analytics || !session) return;

  const filterTester = document.getElementById('voter-filter-select').value;
  const criteria = session.criteria || [];
  const filteredSubs = filterTester
    ? analytics.submissions.filter(s => s.tester_name === filterTester)
    : analytics.submissions;

  const thead = document.getElementById('voter-table-head');
  thead.innerHTML = `
    <tr class="bg-cream-100 text-gray-600 border-b border-cream-200">
      <th class="py-2.5 px-3 font-bold whitespace-nowrap">ผู้เทส</th>
      <th class="py-2.5 px-3 font-bold whitespace-nowrap">เวลา</th>
      ${criteria.map(c => `<th class="py-2.5 px-3 font-bold min-w-[160px]">${escapeHtml(c.name)}</th>`).join('')}
      <th class="py-2.5 px-3 font-bold min-w-[150px]">ความเห็นเพิ่มเติม</th>
    </tr>
  `;

  const tbody = document.getElementById('voter-table-body');
  if (filteredSubs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${criteria.length + 3}" class="py-6 text-center text-gray-400">ไม่พบข้อมูล</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredSubs.map(sub => {
    const timeStr = sub.timestamp
      ? new Date(sub.timestamp).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      : '-';
    return `
      <tr class="hover:bg-cream-50 align-top">
        <td class="py-3 px-3 font-bold text-tea-800 whitespace-nowrap">${escapeHtml(sub.tester_name)}</td>
        <td class="py-3 px-3 text-gray-400 whitespace-nowrap text-xs">${escapeHtml(timeStr)}</td>
        ${criteria.map(c => {
          const r = sub.byCriteria[c.id];
          return `<td class="py-3 px-3 text-gray-700 text-xs leading-relaxed">${r ? escapeHtml(r.answer_summary) : '<span class="text-gray-300">-</span>'}</td>`;
        }).join('')}
        <td class="py-3 px-3 text-gray-600 text-xs">${sub.note ? escapeHtml(sub.note) : '<span class="text-gray-300">-</span>'}</td>
      </tr>
    `;
  }).join('');
}

function exportCsv() {
  const analytics = window._latestAnalytics;
  const session = dashState.activeSession;
  if (!analytics || !session) return;

  const criteria = session.criteria || [];
  const headers = ['ผู้เทส', 'เวลาที่บันทึก', ...criteria.map(c => c.name), 'ความเห็นเพิ่มเติม'];
  const rows = analytics.submissions.map(sub => [
    sub.tester_name,
    sub.timestamp,
    ...criteria.map(c => (sub.byCriteria[c.id] ? sub.byCriteria[c.id].answer_summary : '')),
    sub.note || ''
  ]);

  const csvCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const csvContent = '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tea-tasting-${session.test_date || 'report'}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openDashImageModal(url, caption = '') {
  const modal = document.getElementById('dash-image-modal');
  const img = document.getElementById('dash-image-modal-img');
  const cap = document.getElementById('dash-image-modal-caption');
  if (!modal || !img) return;
  img.src = url;
  if (cap) cap.textContent = caption;
  modal.classList.remove('hidden');
}

function closeDashImageModal() {
  const modal = document.getElementById('dash-image-modal');
  if (modal) modal.classList.add('hidden');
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
