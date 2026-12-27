/* 数据层：题库规范化 + localStorage 进度存储 */
(function () {
  const App = window.App;
  const U = App.util;

  const KEY = 'final-exam-review/v1';
  const PALETTE = ['#1f6f5c', '#b45309', '#6d4aa6', '#0369a1', '#b23a48', '#4d7c0f', '#0f766e', '#9a3412'];
  const OPTION_KEYS = 'ABCDEFGH';
  const TYPE_ALIASES = {
    single: 'single', multi: 'multi', judge: 'judge', fill: 'fill', short: 'short',
    '单选': 'single', '单选题': 'single', '单项选择题': 'single',
    '多选': 'multi', '多选题': 'multi', '多项选择题': 'multi', '不定项选择题': 'multi',
    '判断': 'judge', '判断题': 'judge',
    '填空': 'fill', '填空题': 'fill',
    '简答': 'short', '简答题': 'short', '论述': 'short', '论述题': 'short',
    '名词解释': 'short', '问答': 'short', '问答题': 'short'
  };

  let bank = null;
  let state = null;
  let memoryOnly = false;

  /* ---------- 题库规范化 ---------- */

  function hashStr(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function parseOptions(raw) {
    let arr = [];
    if (Array.isArray(raw)) {
      arr = raw.map((o, i) => {
        if (typeof o === 'string') {
          const m = o.match(/^\s*([A-H])[.、．:：)）]?\s*(.*)$/s);
          if (m) return { key: m[1], text: m[2] };
          return { key: OPTION_KEYS[i] || String(i + 1), text: o };
        }
        const key = String(o && o.key != null ? o.key : (OPTION_KEYS[i] || i + 1)).trim().toUpperCase().replace(/[^A-H0-9]/g, '');
        return { key: key || (OPTION_KEYS[i] || String(i + 1)), text: String(o && o.text != null ? o.text : '') };
      });
    } else if (raw && typeof raw === 'object') {
      arr = Object.entries(raw).map(([k, v]) => ({ key: String(k).trim().toUpperCase(), text: String(v) }));
    }
    // 去重、保证 key 存在
    const seen = new Set();
    const out = [];
    arr.forEach((o, i) => {
      let key = o.key || (OPTION_KEYS[i] || String(i + 1));
      if (seen.has(key)) key = OPTION_KEYS[i] || (key + i);
      seen.add(key);
      out.push({ key, text: String(o.text || '').trim() });
    });
    return out;
  }

  function normalizeJudge(a) {
    const s = String(a == null ? '' : (Array.isArray(a) ? a[0] : a)).trim();
    if (/^(T|TRUE|对|正确|√|是|Y|YES)$/i.test(s)) return 'T';
    if (/^(F|FALSE|错|错误|×|X|否|N|NO)$/i.test(s)) return 'F';
    if (/^A$/i.test(s)) return 'T';
    if (/^B$/i.test(s)) return 'F';
    return 'F';
  }

  function normalizeQuestion(raw, subject, usedIds) {
    if (!raw || typeof raw !== 'object') return null;
    let type = TYPE_ALIASES[raw.type] || TYPE_ALIASES[String(raw.type || '').trim()] || null;
    if (!type) type = String(raw.type || '').toLowerCase();
    if (!TYPE_ALIASES[type] && !['single', 'multi', 'judge', 'fill', 'short'].includes(type)) type = 'single';

    const q = {
      type,
      chapter: String(raw.chapter || '').trim(),
      origNo: String(raw.origNo || '').trim(),
      stem: String(raw.stem != null ? raw.stem : '').trim(),
      options: [],
      answer: null,
      explanation: String(raw.explanation || raw.analysis || '').trim(),
      source: String(raw.source || '').trim()
    };
    if (!q.stem) return null;

    if (type === 'judge') {
      q.options = [{ key: 'T', text: '正确' }, { key: 'F', text: '错误' }];
      q.answer = normalizeJudge(raw.answer);
    } else if (type === 'single' || type === 'multi') {
      q.options = parseOptions(raw.options);
      if (q.options.length === 0 && q.stem) {
        // 没有选项时，退化为简答题以免整题被丢弃
        q.type = 'short';
        type = 'short';
      }
      if (type === 'single') {
        const a = Array.isArray(raw.answer) ? raw.answer[0] : raw.answer;
        let s = String(a == null ? '' : a).trim();
        const m = s.match(/^\s*([A-H])[.、．:：)）\s]/i) || s.match(/^\s*([A-H])$/i);
        let key = m ? m[1].toUpperCase() : null;
        if (!key) {
          const byText = q.options.find(o => o.text.trim() === s);
          key = byText ? byText.key : (s ? s.toUpperCase() : (q.options[0] ? q.options[0].key : null));
        }
        if (q.options.length && !q.options.some(o => o.key === key)) key = q.options[0].key;
        q.answer = key;
      } else {
        let letters = [];
        if (Array.isArray(raw.answer)) {
          raw.answer.forEach(a => {
            const m = String(a).trim().match(/^\s*([A-H])/i);
            if (m) letters.push(m[1].toUpperCase());
            else {
              const byText = q.options.find(o => o.text.trim() === String(a).trim());
              if (byText) letters.push(byText.key);
            }
          });
        } else {
          const s = String(raw.answer == null ? '' : raw.answer).toUpperCase();
          letters = s.match(/[A-H]/g) || [];
        }
        const valid = new Set(q.options.map(o => o.key));
        letters = [...new Set(letters.filter(l => valid.has(l)))].sort();
        if (letters.length === 0 && q.options.length) letters = [q.options[0].key];
        q.answer = letters;
      }
    } else if (type === 'fill') {
      if (Array.isArray(raw.answer)) q.answer = raw.answer.map(a => String(a).trim()).filter(Boolean);
      else q.answer = String(raw.answer == null ? '' : raw.answer).split(/\s*[|｜]\s*/).map(s => s.trim()).filter(Boolean);
    } else {
      q.answer = String(raw.answer == null ? '' : raw.answer).trim();
    }

    // 稳定 id：优先沿用导入时给好的 id
    let id = raw.id ? String(raw.id) : ('q_' + hashStr(subject.name + '|' + q.origNo + '|' + q.stem));
    if (usedIds.has(id)) {
      let n = 2;
      while (usedIds.has(id + '-' + n)) n++;
      id = id + '-' + n;
    }
    usedIds.add(id);
    q.id = id;
    return q;
  }

  function buildBank(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const subjectsRaw = Array.isArray(raw.subjects) ? raw.subjects : [];
    const result = {
      meta: Object.assign({ title: '题库', isDemo: false, generatedAt: '' }, raw.meta || {}),
      subjects: [],
      items: [],
      byId: new Map()
    };
    const usedIds = new Set();
    subjectsRaw.forEach((s, si) => {
      const subject = {
        id: String(s.id || ('subject-' + si)),
        name: String(s.name || ('学科 ' + (si + 1))),
        color: s.color || PALETTE[si % PALETTE.length],
        chapters: [],
        questions: []
      };
      const qs = Array.isArray(s.questions) ? s.questions : [];
      qs.forEach(rq => {
        const q = normalizeQuestion(rq, subject, usedIds);
        if (!q) return;
        subject.questions.push(q);
        if (q.chapter && !subject.chapters.includes(q.chapter)) subject.chapters.push(q.chapter);
        const item = { q, subject };
        result.items.push(item);
        result.byId.set(q.id, item);
      });
      (Array.isArray(s.chapters) ? s.chapters : []).forEach(c => {
        c = String(c || '').trim();
        if (c && !subject.chapters.includes(c)) subject.chapters.push(c);
      });
      result.subjects.push(subject);
    });
    return result;
  }

  /* ---------- 持久化状态 ---------- */

  function defaultState() {
    return {
      v: 1,
      createdAt: Date.now(),
      qstats: {},
      wrong: {},
      favorites: {},
      sessions: [],
      lastSubjectId: '',
      drafts: {},
      settings: { shuffleOptions: false, autoMaster: true }
    };
  }

  function readLS() {
    try {
      return window.localStorage.getItem(KEY);
    } catch (e) {
      memoryOnly = true;
      return null;
    }
  }

  function writeLS(str) {
    try {
      window.localStorage.setItem(KEY, str);
      memoryOnly = false;
      return true;
    } catch (e) {
      memoryOnly = true;
      return false;
    }
  }

  function loadState() {
    let parsed = null;
    try {
      parsed = JSON.parse(readLS() || 'null');
    } catch (e) {
      parsed = null;
    }
    const base = defaultState();
    if (!parsed || typeof parsed !== 'object') return base;
    const s = Object.assign(base, parsed);
    s.settings = Object.assign(base.settings, parsed.settings || {});
    if (!s.qstats || typeof s.qstats !== 'object') s.qstats = {};
    if (!s.wrong || typeof s.wrong !== 'object') s.wrong = {};
    if (!s.favorites || typeof s.favorites !== 'object') s.favorites = {};
    if (!Array.isArray(s.sessions)) s.sessions = [];
    if (typeof s.lastSubjectId !== 'string') s.lastSubjectId = '';
    if (!s.drafts || typeof s.drafts !== 'object' || Array.isArray(s.drafts)) s.drafts = {};
    return s;
  }

  function save() {
    return writeLS(JSON.stringify(state));
  }

  function init() {
    bank = buildBank(window.QB_DATA || {});
    state = loadState();
    App.bank = bank;
  }

  /* ---------- 记录操作 ---------- */

  function recordOutcome(qid, correct) {
    const now = Date.now();
    const st = state.qstats[qid] || (state.qstats[qid] = { seen: 0, correct: 0, lastAt: 0, lastWrongAt: 0 });
    st.seen = (st.seen || 0) + 1;
    if (correct) st.correct = (st.correct || 0) + 1;
    else st.lastWrongAt = now;
    st.lastAt = now;

    if (!correct) {
      const w = state.wrong[qid] || (state.wrong[qid] = { count: 0, lastAt: 0, streak: 0, masteredAt: 0 });
      w.count = (w.count || 0) + 1;
      w.lastAt = now;
      w.masteredAt = 0;
      w.streak = 0;
    } else {
      const w = state.wrong[qid];
      if (w && !w.masteredAt) {
        w.streak = (w.streak || 0) + 1;
        if (w.streak >= 2 && state.settings.autoMaster) w.masteredAt = now;
      }
    }
    save();
  }

  function recordSession(s) {
    state.sessions.push(Object.assign({ id: 's_' + Date.now().toString(36), at: Date.now() }, s));
    if (state.sessions.length > 30) state.sessions = state.sessions.slice(-30);
    save();
  }

  function toggleFavorite(qid) {
    if (state.favorites[qid]) delete state.favorites[qid];
    else state.favorites[qid] = Date.now();
    save();
    return !!state.favorites[qid];
  }

  function markMastered(qid) {
    const w = state.wrong[qid];
    if (!w) return;
    w.masteredAt = Date.now();
    save();
  }

  function unmarkMastered(qid) {
    const w = state.wrong[qid];
    if (!w) return;
    w.masteredAt = 0;
    w.streak = 0;
    save();
  }

  function removeWrong(qid) {
    delete state.wrong[qid];
    save();
  }

  function clearLearning() {
    state.qstats = {};
    state.wrong = {};
    state.favorites = {};
    state.sessions = [];
    state.drafts = {};
    save();
  }

  function toggleSetting(key) {
    state.settings[key] = !state.settings[key];
    save();
    return !!state.settings[key];
  }

  function rememberSubject(id) {
    if (!id || !state || state.lastSubjectId === id) return;
    state.lastSubjectId = String(id);
    save();
  }

  /* 每个学科只保留最近一份未完成的日常练习 */
  function saveDraft(draft) {
    if (!draft || typeof draft !== 'object' || !draft.subjectId) return false;
    if (!state.drafts || typeof state.drafts !== 'object' || Array.isArray(state.drafts)) state.drafts = {};
    state.drafts[String(draft.subjectId)] = draft;
    return save();
  }

  function removeDraft(subjectId) {
    if (!subjectId || !state.drafts || !Object.prototype.hasOwnProperty.call(state.drafts, subjectId)) return;
    delete state.drafts[subjectId];
    save();
  }

  function exportData() {
    return {
      app: '期末刷题',
      version: 1,
      exportedAt: new Date().toISOString(),
      bankGeneratedAt: bank.meta.generatedAt || '',
      data: state
    };
  }

  function importData(obj) {
    const d = obj && obj.data && typeof obj.data === 'object' ? obj.data : obj;
    if (!d || typeof d !== 'object' || !d.qstats || typeof d.qstats !== 'object' || !d.wrong || typeof d.wrong !== 'object') {
      return { ok: false, error: '这不是有效的进度备份文件' };
    }
    const base = defaultState();
    state = Object.assign(base, d);
    state.settings = Object.assign(base.settings, d.settings || {});
    if (!state.favorites || typeof state.favorites !== 'object') state.favorites = {};
    if (!Array.isArray(state.sessions)) state.sessions = [];
    if (typeof state.lastSubjectId !== 'string') state.lastSubjectId = '';
    if (!state.drafts || typeof state.drafts !== 'object' || Array.isArray(state.drafts)) state.drafts = {};
    save();
    return { ok: true };
  }

  const Store = {
    init,
    get state() { return state; },
    recordOutcome,
    recordSession,
    toggleFavorite,
    markMastered,
    unmarkMastered,
    removeWrong,
    clearLearning,
    toggleSetting,
    rememberSubject,
    saveDraft,
    removeDraft,
    exportData,
    importData,
    get memoryOnly() { return memoryOnly; }
  };

  App.Store = Store;
})();
