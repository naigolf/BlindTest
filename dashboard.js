/**
 * Tea Sensory Lab - Executive Dashboard Logic
 */

let currentSessionId = '';
let dashState = {
  sessions: [],
  activeSession: null,
  testers: [],
  responses: []
};
let chartInstances = [];

const PALETTE = [
  '#2D5A3D', '#C88A3B', '#3B82F6', '#E11D48', '#8B5CF6',
  '#0D9488', '#EA580C', '#65A30D', '#0284C7', '#DB2777'
];

document.addEventListener('DOMContentLoaded', () => {
  updateBackLink();
  const params = new URLSearchParams(window.location.search);
  const initialSession = params.get('session') || '';
  loadDashboardData(initialSession);
});

function updateBackLink() {
  const apiUrl = TeaAPI.getApiUrl();
  const link = document.getElementById('back-to-form-link');
  if (link) {
    link.href = apiUrl ? `index.html?api=${encodeURIComponent(apiUrl)}` : 'index.html';
  }
}

async function loadDashboardData(sessionId = '') {
  document.getElementById('dash-loading').classList.remove('hidden');
  document.getElementById('dash-content').classList.add('hidden');
  document.getElementById('dash-empty').classList.add('hidden');

  try {
    const data = await TeaAPI.getDashboard(sessionId);
    dashState.sessions = data.sessions || [];
    dashState.activeSession = data.activeSession || null;
    dashState.testers = data.testers || [];
    dashState.responses = data.responses || [];
    currentSessionId = dashState.activeSession ? dashState.activeSession.session_id : '';

    populateSessionSelector();
    document.getElementById('dash-loading').classList.add('hidden');

    if (!dashState.activeSession || dashState.responses.length === 0) {
      document.getElementById('dash-empty').classList.remove('hidden');
      lucide.createIcons();
      return;
    }

    document.getElementById('dash-content').classList.remove('hidden');
    renderDashboard();
    lucide.createIcons();
  } catch (err) {
    document.getElementById('dash-loading').innerHTML = `
      <div class="max-w-md mx-auto bg-white rounded-2xl border border-red-200 p-6">
        <p class="text-red-600 font-bold mb-1">โหลดข้อมูล Dashboard ไม่สำเร็จ</p>
        <p class="text-xs text-gray-500 mb-4">${escapeHtml(err.message)}</p>
        <button onclick="loadDashboardData()" class="px-4 py-2 rounded-xl bg-tea-600 text-white text-sm font-semibold">ลองใหม่</button>
      </div>
    `;
  }
}

function populateSessionSelector() {
  const sel = document.getElementById('session-selector');
  if (!dashState.sessions.length) {
    sel.innerHTML = `<option value="" class="text-gray-800">ไม่มีรอบการเทส</option>`;
    return;
  }
  sel.innerHTML = dashState.sessions.map(s => `
    <option value="${s.session_id}" ${s.session_id === currentSessionId ? 'selected' : ''} class="text-gray-800">
      ${escapeHtml(s.test_name)} (${formatThaiDate(s.test_date)})
    </option>
  `).join('');
}

function onSessionChange(sessionId) {
  loadDashboardData(sessionId);
}

function destroyAllCharts() {
  chartInstances.forEach(c => { try { c.destroy(); } catch (e) {} });
  chartInstances = [];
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
  const analytics = computeAnalytics(session, dashState.responses);

  // Header & Mode Badge
  document.getElementById('dash-session-title').textContent = session.test_name;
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
  document.getElementById('kpi-winner').textContent = winner ? winner.product.name : '-';
  document.getElementById('kpi-winner-score').textContent =
    winner ? `คะแนนรวม ${winner.overallScore.toFixed(1)} / 100` : '-';

  // Leaderboard Table
  const tbody = document.getElementById('leaderboard-tbody');
  const medals = ['🥇', '🥈', '🥉'];
  tbody.innerHTML = analytics.leaderboard.map((item, idx) => `
    <tr class="hover:bg-cream-50">
      <td class="py-3 px-2 text-center font-bold text-base">${medals[idx] || (idx + 1)}</td>
      <td class="py-3 px-2 font-bold text-gray-800">${escapeHtml(item.product.name)}</td>
      <td class="py-3 px-2">
        <div class="flex items-center gap-2">
          <div class="flex-1 h-2.5 rounded-full bg-cream-200 overflow-hidden max-w-[140px]">
            <div class="h-full rounded-full ${idx === 0 ? 'bg-amber-500' : 'bg-tea-600'}" style="width:${Math.min(item.overallScore, 100).toFixed(1)}%"></div>
          </div>
          <span class="font-bold text-tea-800 w-10 text-right">${item.overallScore.toFixed(1)}</span>
        </div>
      </td>
      <td class="py-3 px-2 text-xs text-gray-500 hidden sm:table-cell">
        ${item.topAspect ? `เด่นด้าน: <strong class="text-tea-700">${escapeHtml(item.topAspect.name)}</strong> (${item.topAspect.score.toFixed(0)}%)` : '-'}
      </td>
    </tr>
  `).join('');

  // Overall Bar Chart
  const overallCtx = document.getElementById('overall-chart').getContext('2d');
  chartInstances.push(new Chart(overallCtx, {
    type: 'bar',
    data: {
      labels: analytics.leaderboard.map(i => i.product.name),
      datasets: [{
        label: 'คะแนนรวม (เต็ม 100)',
        data: analytics.leaderboard.map(i => Number(i.overallScore.toFixed(1))),
        backgroundColor: analytics.leaderboard.map((_, i) => i === 0 ? '#D97706' : '#2D5A3D'),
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
  renderCriteriaBreakdown(session, analytics);

  // Voter Filter & Table
  const voterSel = document.getElementById('voter-filter-select');
  voterSel.innerHTML = `<option value="">ผู้เทสทุกคน (${analytics.uniqueTesters.length} คน)</option>` +
    analytics.uniqueTesters.map(name => `<option value="${escapeAttr(name)}">${escapeHtml(name)}</option>`).join('');

  window._latestAnalytics = analytics;
  renderVoterTable();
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
    let extraDetailHtml = '';

    if (c.type === 'ranking') {
      const sorted = [...products].sort((a, b) => cs.details[b.id].totalPoints - cs.details[a.id].totalPoints);
      extraDetailHtml = `
        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-xs text-left">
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
                return `
                  <tr>
                    <td class="py-1.5 font-semibold text-gray-800">${escapeHtml(p.name)}</td>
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
            const nameA = productMap[pr.a]?.name || pr.a;
            const nameB = productMap[pr.b]?.name || pr.b;
            const pctA = pr.total > 0 ? Math.round((pr.aWins / pr.total) * 100) : 0;
            const pctB = pr.total > 0 ? Math.round((pr.bWins / pr.total) * 100) : 0;
            return `
              <div class="p-2.5 rounded-xl bg-cream-50 border border-cream-200 text-xs">
                <div class="flex justify-between font-bold mb-1">
                  <span class="${pr.aWins >= pr.bWins ? 'text-tea-700' : 'text-gray-500'}">${escapeHtml(nameA)} (${pr.aWins} โหวต · ${pctA}%)</span>
                  <span class="${pr.bWins >= pr.aWins ? 'text-tea-700' : 'text-gray-500'}">${escapeHtml(nameB)} (${pr.bWins} โหวต · ${pctB}%)</span>
                </div>
                <div class="h-2 rounded-full bg-cream-200 overflow-hidden flex">
                  <div class="bg-tea-600 h-full" style="width:${pctA}%"></div>
                  <div class="bg-amber-400 h-full" style="width:${100 - pctA - pctB}%"></div>
                  <div class="bg-sky-500 h-full" style="width:${pctB}%"></div>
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
            return `
              <div class="p-2 rounded-xl bg-cream-50 border border-cream-200 text-xs">
                <div class="font-bold text-gray-800 truncate">${escapeHtml(p.name)}</div>
                <div class="text-amber-600 font-bold text-sm mt-0.5">${s.avg.toFixed(2)} <span class="text-[10px] text-gray-400 font-normal">/ ${cs.details.maxScore}</span></div>
                <div class="text-[10px] text-gray-400">ต่ำสุด ${s.min ?? '-'} · สูงสุด ${s.max ?? '-'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="bg-white rounded-2xl border border-cream-200 shadow-sm p-5 print-break-inside">
        <div class="flex items-center justify-between gap-2 mb-3">
          <div>
            <h4 class="font-bold text-gray-800 text-base">${idx + 1}. ${escapeHtml(c.name)}</h4>
            <p class="text-xs text-gray-400">รูปแบบ: ${typeLabelMap[c.type] || c.type} · ผู้ตอบ ${cs.responseCount} คน</p>
          </div>
        </div>
        <div class="h-56 relative">
          <canvas id="criteria-chart-${idx}"></canvas>
        </div>
        ${extraDetailHtml}
      </div>
    `;
  }).join('');

  // วาดกราฟของแต่ละหัวข้อ
  analytics.criteriaStats.forEach((cs, idx) => {
    const c = cs.criteria;
    const canvas = document.getElementById(`criteria-chart-${idx}`);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const labels = products.map(p => p.name);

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

      chartInstances.push(new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'อ่อนไป (%)', data: weakData, backgroundColor: '#38BDF8' },
            { label: 'พอดี (%)', data: okData, backgroundColor: '#10B981' },
            { label: 'เข้มไป (%)', data: strongData, backgroundColor: '#F97316' }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true, max: 100, grid: { color: '#F0EDE5' } },
            y: { stacked: true, grid: { display: false } }
          },
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
        }
      }));
    } else if (c.type === 'choice') {
      const votes = products.map(p => cs.details.byProduct[p.id].votes);
      chartInstances.push(new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: votes,
            backgroundColor: products.map((_, i) => PALETTE[i % PALETTE.length]),
            borderWidth: 2,
            borderColor: '#FFFFFF'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'right', labels: { boxWidth: 12, font: { size: 12 } } } }
        }
      }));
    } else {
      let dataValues = [];
      let yMax = undefined;
      let datasetLabel = '';

      if (c.type === 'ranking') {
        datasetLabel = 'คะแนนอันดับ (Borda)';
        dataValues = products.map(p => cs.details[p.id].totalPoints);
      } else if (c.type === 'compare') {
        datasetLabel = 'อัตราการชนะ (%)';
        dataValues = products.map(p => Number(cs.details.byProduct[p.id].winRate.toFixed(1)));
        yMax = 100;
      } else if (c.type === 'rating') {
        datasetLabel = `คะแนนเฉลี่ย (เต็ม ${cs.details.maxScore})`;
        dataValues = products.map(p => Number(cs.details.byProduct[p.id].avg.toFixed(2)));
        yMax = cs.details.maxScore;
      }

      chartInstances.push(new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: datasetLabel,
            data: dataValues,
            backgroundColor: products.map((_, i) => PALETTE[i % PALETTE.length]),
            borderRadius: 6,
            maxBarThickness: 40
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, max: yMax, grid: { color: '#F0EDE5' } },
            x: { grid: { display: false } }
          }
        }
      }));
    }
  });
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
