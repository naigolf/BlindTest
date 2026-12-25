/**
 * API Client สำหรับเชื่อมต่อ Google Apps Script Backend
 * พร้อมโหมดทดลองใช้งาน (Demo Mode) ผ่าน LocalStorage เมื่อยังไม่ได้ตั้งค่า URL
 */
(function () {
  const DEMO_STORAGE_KEY = 'tea_sensory_demo_db_v1';
  const SAVED_API_KEY = 'tea_sensory_gas_api_url';

  function getApiUrl() {
    const params = new URLSearchParams(window.location.search);
    const paramApi = (params.get('api') || '').trim();
    if (paramApi && /^https:\/\/script\.google\.com\//.test(paramApi)) {
      try { localStorage.setItem(SAVED_API_KEY, paramApi); } catch (e) {}
      return paramApi;
    }
    const configApi = (window.APP_CONFIG && window.APP_CONFIG.GAS_API_URL || '').trim();
    if (configApi && /^https:\/\/script\.google\.com\//.test(configApi)) {
      return configApi;
    }
    try {
      const saved = (localStorage.getItem(SAVED_API_KEY) || '').trim();
      if (saved && /^https:\/\/script\.google\.com\//.test(saved)) {
        return saved;
      }
    } catch (e) {}
    return '';
  }

  function setSavedApiUrl(url) {
    try {
      if (url) {
        localStorage.setItem(SAVED_API_KEY, url.trim());
      } else {
        localStorage.removeItem(SAVED_API_KEY);
      }
    } catch (e) {}
  }

  function isDemoMode() {
    return !getApiUrl();
  }

  // ====== Demo Database (LocalStorage) ======
  function getTodayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function createInitialDemoDb() {
    const today = getTodayStr();
    const sessionId = 'SES-DEMO-001';
    const products = [
      { id: 'p3', name: 'ชา 3' },
      { id: 'p5', name: 'ชา 5' },
      { id: 'p9', name: 'ชา 9' },
      { id: 'p4', name: 'ชา 4' },
      { id: 'p7', name: 'ชา 7' }
    ];
    const criteria = [
      {
        id: 'c1',
        name: 'รสชาติโดยรวม',
        type: 'ranking',
        config: { maxRank: 5 }
      },
      {
        id: 'c2',
        name: 'เปรียบเทียบกลิ่นหอม',
        type: 'compare',
        config: {
          pairs: [
            { a: 'p3', b: 'p5' },
            { a: 'p9', b: 'p4' },
            { a: 'p3', b: 'p9' }
          ],
          allowTie: false
        }
      },
      {
        id: 'c3',
        name: 'คะแนนความกลมกล่อม',
        type: 'rating',
        config: { maxScore: 10 }
      },
      {
        id: 'c4',
        name: 'ระดับความเข้มของชา',
        type: 'jar',
        config: {}
      },
      {
        id: 'c5',
        name: 'ตัวที่อยากให้วางขายที่สุด',
        type: 'choice',
        config: { multiple: false }
      }
    ];

    const sessions = [
      {
        session_id: sessionId,
        test_name: 'เทสชาสูตรพรีเมียม ล็อตพัฒนา #1',
        test_date: today,
        status: 'active',
        products,
        criteria,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }
    ];

    const testers = [
      { tester_id: 'T01', name: 'คุณสมชาย', department: 'R&D', active: true },
      { tester_id: 'T02', name: 'คุณสมหญิง', department: 'QC', active: true },
      { tester_id: 'T03', name: 'คุณมานะ', department: 'ผลิต', active: true },
      { tester_id: 'T04', name: 'คุณพิมพ์ใจ', department: 'การตลาด', active: true },
      { tester_id: 'T05', name: 'คุณวิชัย', department: 'ผู้บริหาร', active: true },
      { tester_id: 'T06', name: 'คุณนภา', department: 'QA', active: true }
    ];

    // ข้อมูลตัวอย่างผลเทส 3 คน เพื่อให้หน้า Dashboard เห็นภาพทันที
    const now = Date.now();
    const demoVotes = [
      {
        tester: 'คุณสมชาย',
        offset: -3600000,
        ranking: ['p9', 'p3', 'p5', 'p7', 'p4'],
        compare: [
          { a: 'p3', b: 'p5', winner: 'p3' },
          { a: 'p9', b: 'p4', winner: 'p9' },
          { a: 'p3', b: 'p9', winner: 'p9' }
        ],
        rating: { p3: 8, p5: 7, p9: 9, p4: 6, p7: 7 },
        jar: { p3: 'just_right', p5: 'too_weak', p9: 'just_right', p4: 'too_strong', p7: 'just_right' },
        choice: ['p9'],
        note: 'ชา 9 หอมชัด หวานปลายลิ้นดีมาก'
      },
      {
        tester: 'คุณสมหญิง',
        offset: -2400000,
        ranking: ['p3', 'p9', 'p7', 'p5', 'p4'],
        compare: [
          { a: 'p3', b: 'p5', winner: 'p3' },
          { a: 'p9', b: 'p4', winner: 'p9' },
          { a: 'p3', b: 'p9', winner: 'p3' }
        ],
        rating: { p3: 9, p5: 6, p9: 8, p4: 5, p7: 8 },
        jar: { p3: 'just_right', p5: 'too_weak', p9: 'too_strong', p4: 'too_strong', p7: 'just_right' },
        choice: ['p3'],
        note: 'ชา 3 ดื่มง่าย นุ่ม ไม่ฝาด'
      },
      {
        tester: 'คุณมานะ',
        offset: -1200000,
        ranking: ['p9', 'p7', 'p3', 'p5', 'p4'],
        compare: [
          { a: 'p3', b: 'p5', winner: 'p5' },
          { a: 'p9', b: 'p4', winner: 'p9' },
          { a: 'p3', b: 'p9', winner: 'p9' }
        ],
        rating: { p3: 7, p5: 7, p9: 9, p4: 6, p7: 8 },
        jar: { p3: 'too_weak', p5: 'just_right', p9: 'just_right', p4: 'too_strong', p7: 'just_right' },
        choice: ['p9'],
        note: 'ชา 9 กลิ่นเอกลักษณ์ดี สีสวย'
      }
    ];

    const nameMap = Object.fromEntries(products.map(p => [p.id, p.name]));
    const jarLabels = { too_weak: 'อ่อนไป', just_right: 'พอดี', too_strong: 'เข้มไป' };
    const responses = [];

    demoVotes.forEach((v, idx) => {
      const subId = `SUB-DEMO-${idx + 1}`;
      const ts = new Date(now + v.offset).toISOString();

      responses.push({
        response_id: `RES-D-${idx}-1`,
        submission_id: subId,
        timestamp: ts,
        session_id: sessionId,
        test_name: sessions[0].test_name,
        test_date: today,
        tester_name: v.tester,
        criteria_id: 'c1',
        criteria_name: 'รสชาติโดยรวม',
        criteria_type: 'ranking',
        answer_summary: v.ranking.map((id, r) => `${r + 1}.${nameMap[id]}`).join(' > '),
        answer: { order: v.ranking },
        note: v.note
      });

      responses.push({
        response_id: `RES-D-${idx}-2`,
        submission_id: subId,
        timestamp: ts,
        session_id: sessionId,
        test_name: sessions[0].test_name,
        test_date: today,
        tester_name: v.tester,
        criteria_id: 'c2',
        criteria_name: 'เปรียบเทียบกลิ่นหอม',
        criteria_type: 'compare',
        answer_summary: v.compare.map(c => `${nameMap[c.a]} vs ${nameMap[c.b]} → ${nameMap[c.winner]}`).join(' | '),
        answer: { comparisons: v.compare },
        note: ''
      });

      responses.push({
        response_id: `RES-D-${idx}-3`,
        submission_id: subId,
        timestamp: ts,
        session_id: sessionId,
        test_name: sessions[0].test_name,
        test_date: today,
        tester_name: v.tester,
        criteria_id: 'c3',
        criteria_name: 'คะแนนความกลมกล่อม',
        criteria_type: 'rating',
        answer_summary: Object.entries(v.rating).map(([id, sc]) => `${nameMap[id]}:${sc}`).join(', '),
        answer: { scores: v.rating },
        note: ''
      });

      responses.push({
        response_id: `RES-D-${idx}-4`,
        submission_id: subId,
        timestamp: ts,
        session_id: sessionId,
        test_name: sessions[0].test_name,
        test_date: today,
        tester_name: v.tester,
        criteria_id: 'c4',
        criteria_name: 'ระดับความเข้มของชา',
        criteria_type: 'jar',
        answer_summary: Object.entries(v.jar).map(([id, val]) => `${nameMap[id]}:${jarLabels[val]}`).join(', '),
        answer: { levels: v.jar },
        note: ''
      });

      responses.push({
        response_id: `RES-D-${idx}-5`,
        submission_id: subId,
        timestamp: ts,
        session_id: sessionId,
        test_name: sessions[0].test_name,
        test_date: today,
        tester_name: v.tester,
        criteria_id: 'c5',
        criteria_name: 'ตัวที่อยากให้วางขายที่สุด',
        criteria_type: 'choice',
        answer_summary: v.choice.map(id => nameMap[id]).join(', '),
        answer: { selected: v.choice },
        note: ''
      });
    });

    return { sessions, testers, responses };
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.sessions)) return parsed;
      }
    } catch (e) {}
    const init = createInitialDemoDb();
    saveDemoDb(init);
    return init;
  }

  function saveDemoDb(db) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
    } catch (e) {}
  }

  function resetDemoDb() {
    const init = createInitialDemoDb();
    saveDemoDb(init);
    return init;
  }

  // ====== Network Helpers ======
  async function gasGet(action, extraParams = {}) {
    const baseUrl = getApiUrl();
    const url = new URL(baseUrl);
    url.searchParams.set('action', action);
    Object.entries(extraParams).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    });
    const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
    return data;
  }

  async function gasPost(payload) {
    const baseUrl = getApiUrl();
    const res = await fetch(baseUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'บันทึกข้อมูลไม่สำเร็จ');
    return data;
  }

  // ====== Public API Methods ======
  const TeaAPI = {
    getApiUrl,
    setSavedApiUrl,
    isDemoMode,
    resetDemoDb,

    async getBootstrap() {
      if (!isDemoMode()) {
        return await gasGet('bootstrap');
      }
      const db = loadDemoDb();
      const activeSession = db.sessions.find(s => s.status === 'active') || db.sessions[0] || null;
      const submittedSet = new Set();
      if (activeSession) {
        db.responses
          .filter(r => r.session_id === activeSession.session_id)
          .forEach(r => submittedSet.add(r.tester_name));
      }
      return {
        ok: true,
        sessions: db.sessions,
        activeSession,
        testers: db.testers.filter(t => t.active !== false),
        submittedTesters: Array.from(submittedSet)
      };
    },

    async getDashboard(sessionId = '') {
      if (!isDemoMode()) {
        return await gasGet('dashboard', { sessionId });
      }
      const db = loadDemoDb();
      let target = sessionId
        ? db.sessions.find(s => s.session_id === sessionId)
        : db.sessions.find(s => s.status === 'active');
      if (!target) target = db.sessions[0] || null;
      const responses = target
        ? db.responses.filter(r => r.session_id === target.session_id)
        : [];
      return {
        ok: true,
        sessions: db.sessions,
        activeSession: target,
        testers: db.testers.filter(t => t.active !== false),
        responses
      };
    },

    async saveSession(session) {
      if (!isDemoMode()) {
        return await gasPost({ action: 'saveSession', session });
      }
      const db = loadDemoDb();
      const nowIso = new Date().toISOString();
      const sessionId = session.session_id || ('SES-' + Date.now());
      const makeActive = session.status !== 'inactive';
      if (makeActive) {
        db.sessions.forEach(s => {
          if (s.session_id !== sessionId) s.status = 'inactive';
        });
      }
      const idx = db.sessions.findIndex(s => s.session_id === sessionId);
      const record = {
        ...session,
        session_id: sessionId,
        status: makeActive ? 'active' : 'inactive',
        created_at: idx >= 0 ? db.sessions[idx].created_at : nowIso,
        updated_at: nowIso
      };
      if (idx >= 0) {
        db.sessions[idx] = record;
      } else {
        db.sessions.unshift(record);
      }
      saveDemoDb(db);
      return { ok: true, session_id: sessionId, sessions: db.sessions };
    },

    async setActiveSession(sessionId) {
      if (!isDemoMode()) {
        return await gasPost({ action: 'setActiveSession', sessionId });
      }
      const db = loadDemoDb();
      db.sessions.forEach(s => {
        s.status = s.session_id === sessionId ? 'active' : 'inactive';
      });
      saveDemoDb(db);
      return { ok: true, sessions: db.sessions };
    },

    async deleteSession(sessionId) {
      if (!isDemoMode()) {
        return await gasPost({ action: 'deleteSession', sessionId });
      }
      const db = loadDemoDb();
      db.sessions = db.sessions.filter(s => s.session_id !== sessionId);
      saveDemoDb(db);
      return { ok: true, sessions: db.sessions };
    },

    async addTester(tester) {
      if (!isDemoMode()) {
        return await gasPost({ action: 'addTester', tester });
      }
      const db = loadDemoDb();
      db.testers.push({
        tester_id: 'T' + String(db.testers.length + 1).padStart(2, '0'),
        name: tester.name.trim(),
        department: (tester.department || '').trim(),
        active: true
      });
      saveDemoDb(db);
      return { ok: true, testers: db.testers };
    },

    async submitResponse(payload) {
      if (!isDemoMode()) {
        return await gasPost({ action: 'submitResponse', ...payload });
      }
      const db = loadDemoDb();
      const now = Date.now();
      const tsIso = new Date(now).toISOString();
      const subId = 'SUB-' + now;
      payload.answers.forEach((ans, idx) => {
        db.responses.push({
          response_id: `RES-${now}-${idx + 1}`,
          submission_id: subId,
          timestamp: tsIso,
          session_id: payload.session_id,
          test_name: payload.test_name,
          test_date: payload.test_date,
          tester_name: payload.tester_name,
          criteria_id: ans.criteria_id,
          criteria_name: ans.criteria_name,
          criteria_type: ans.criteria_type,
          answer_summary: ans.answer_summary,
          answer: ans.answer,
          note: ans.note || payload.overall_note || ''
        });
      });
      saveDemoDb(db);
      return { ok: true, submission_id: subId, saved_rows: payload.answers.length };
    }
  };

  window.TeaAPI = TeaAPI;
})();
