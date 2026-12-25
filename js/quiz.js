/* 组卷与判分逻辑 */
(function () {
  const App = window.App;
  const U = App.util;

  const TYPES = {
    single: { label: '单选题', short: '单选' },
    multi: { label: '多选题', short: '多选' },
    judge: { label: '判断题', short: '判断' },
    fill: { label: '填空题', short: '填空' },
    short: { label: '简答题', short: '简答' }
  };

  const MODES = {
    random: { label: '随机抽题', start: '开始随机抽题', desc: '从题库中随机抽取一组题，快速检验掌握程度。', icon: 'shuffle' },
    order: { label: '全部题目', start: '开始全部题目', desc: '按章节顺序把这一科的题过一遍，章节之间清晰分隔。', icon: 'layers' },
    chapter: { label: '按章节出题', start: '开始章节练习', desc: '选定一个章节，按顺序把这一章的题练完。', icon: 'book' },
    smart: { label: '智能组卷', start: '开始智能组卷', desc: '错题、薄弱题和没做过的题优先，针对性地练。', icon: 'sparkles' },
    wrong: { label: '错题重练', start: '开始错题重练', desc: '只练错题本里还没掌握的题。', icon: 'alert' },
    highfreq: { label: '高频错题', start: '开始高频错题', desc: '优先练错得最多的题（错 2 次及以上）。', icon: 'flag' },
    favorite: { label: '收藏题', start: '开始收藏题练习', desc: '练习你收藏起来的题目。', icon: 'star' },
    exam: { label: '模拟考试', start: '开始模拟考试', desc: '计时、不即时显示答案，交卷后统一判分。', icon: 'award' }
  };

  const PRACTICE_MODES = ['random', 'order', 'chapter', 'smart', 'wrong', 'highfreq', 'favorite'];
  const UNCATEGORIZED = '未分章节';

  function subjectChapters(subjectId) {
    const sub = App.bank.subjects.find(s => s.id === subjectId);
    if (!sub) return [];
    const list = [];
    const seen = new Set();
    (Array.isArray(sub.chapters) ? sub.chapters : []).forEach(ch => {
      if (ch && !seen.has(ch)) { seen.add(ch); list.push(ch); }
    });
    (sub.questions || []).forEach(q => {
      if (q.chapter && !seen.has(q.chapter)) { seen.add(q.chapter); list.push(q.chapter); }
    });
    if ((sub.questions || []).some(q => !q.chapter) && !seen.has(UNCATEGORIZED)) {
      seen.add(UNCATEGORIZED);
      list.push(UNCATEGORIZED);
    }
    return list;
  }

  function chapterRankFor(subjectId) {
    const map = new Map();
    subjectChapters(subjectId).forEach((ch, i) => map.set(ch, i));
    return map;
  }

  function sortByChapter(items) {
    const subOrder = new Map(App.bank.subjects.map((s, i) => [s.id, i]));
    const ranks = new Map();
    const rankOf = sid => {
      if (!ranks.has(sid)) ranks.set(sid, chapterRankFor(sid));
      return ranks.get(sid);
    };
    return items.slice().sort((a, b) => {
      const so = (subOrder.get(a.subject.id) ?? 0) - (subOrder.get(b.subject.id) ?? 0);
      if (so) return so;
      const ra = rankOf(a.subject.id), rb = rankOf(b.subject.id);
      const keyA = a.q.chapter || (ra.has(UNCATEGORIZED) ? UNCATEGORIZED : '');
      const keyB = b.q.chapter || (rb.has(UNCATEGORIZED) ? UNCATEGORIZED : '');
      const ca = ra.has(keyA) ? ra.get(keyA) : 1e9;
      const cb = rb.has(keyB) ? rb.get(keyB) : 1e9;
      return ca - cb;
    });
  }

  function buildPool(filters) {
    const f = filters || {};
    return App.bank.items.filter(({ q, subject }) => {
      if (f.subjectId && f.subjectId !== 'all' && subject.id !== f.subjectId) return false;
      if (f.chapters && f.chapters.length) {
        const qch = q.chapter || '';
        const hit = f.chapters.some(c => c === qch || (!qch && c === UNCATEGORIZED));
        if (!hit) return false;
      }
      if (f.types && f.types.length && !f.types.includes(q.type)) return false;
      return true;
    });
  }

  function isActiveWrong(item) {
    const w = App.Store.state.wrong[item.q.id];
    return !!(w && !w.masteredAt);
  }

  function isHighFreq(item) {
    const w = App.Store.state.wrong[item.q.id];
    return !!(w && !w.masteredAt && w.count >= 2);
  }

  function availableCount(mode, filters) {
    const pool = buildPool(filters);
    const st = App.Store.state;
    switch (mode) {
      case 'wrong': return pool.filter(isActiveWrong).length;
      case 'highfreq': return pool.filter(isHighFreq).length;
      case 'favorite': return pool.filter(x => st.favorites[x.q.id]).length;
      case 'exam': return pool.filter(x => x.q.type !== 'short').length;
      default: return pool.length;
    }
  }

  function smartWeight(item) {
    const st = App.Store.state;
    const s = st.qstats[item.q.id];
    const w = st.wrong[item.q.id];
    let weight = 1;
    if (w && !w.masteredAt) weight += 4 + Math.min(w.count || 1, 5) * 2;
    if (!s || !s.seen) weight += 1.5;
    if (s && s.seen >= 2 && (s.correct || 0) / s.seen < 0.6) weight += 2;
    if (st.favorites[item.q.id]) weight += 0.5;
    return weight;
  }

  function byWrong(a, b) {
    const wa = App.Store.state.wrong[a.q.id] || {};
    const wb = App.Store.state.wrong[b.q.id] || {};
    return (wb.count - wa.count) || ((wb.lastAt || 0) - (wa.lastAt || 0));
  }

  function buildSession(opts) {
    const o = opts || {};
    const mode = o.mode || 'random';
    const filters = { subjectId: o.subjectId || 'all', chapters: o.chapter ? [o.chapter] : (o.chapters || []), types: o.types || [] };
    const st = App.Store.state;
    let items;

    if (Array.isArray(o.qids) && o.qids.length) {
      const map = new Map(App.bank.items.map(x => [x.q.id, x]));
      items = o.qids.map(id => map.get(id)).filter(Boolean);
    } else if (mode === 'exam') {
      items = buildPool(filters).filter(x => x.q.type !== 'short');
      items = o.order === 'order' ? sortByChapter(items) : U.shuffle(items);
    } else {
      const pool = buildPool(filters);
      switch (mode) {
        case 'order':
        case 'chapter': items = sortByChapter(pool); break;
        case 'smart': items = U.weightedOrder(pool.map(x => ({ item: x, weight: smartWeight(x) }))).map(x => x.item); break;
        case 'wrong': items = pool.filter(isActiveWrong).sort(byWrong); break;
        case 'highfreq': items = pool.filter(isHighFreq).sort(byWrong); break;
        case 'favorite': items = pool.filter(x => st.favorites[x.q.id]).sort((a, b) => (st.favorites[b.q.id] || 0) - (st.favorites[a.q.id] || 0)); break;
        default: items = U.shuffle(pool);
      }
    }

    let count = o.count;
    if (count === 'all' || count == null || count === '') count = items.length;
    count = Number(count);
    if (!Number.isFinite(count) || count <= 0) count = items.length;
    items = items.slice(0, Math.min(count, items.length));

    let subjectName;
    if (Array.isArray(o.qids) && o.qids.length) {
      subjectName = '错题回顾';
    } else if (filters.subjectId === 'all') {
      subjectName = '全部学科';
    } else {
      const sub = App.bank.subjects.find(s => s.id === filters.subjectId);
      subjectName = sub ? sub.name : '所选学科';
    }

    let title;
    if (o.title) title = o.title;
    else if (o.qids && o.qids.length) title = '错题重练';
    else if (mode === 'exam') title = '模拟考试';
    else title = (MODES[mode] && MODES[mode].label) || '练习';

    return {
      items,
      meta: {
        mode, subjectId: filters.subjectId, subjectName,
        chapter: o.chapter || (filters.chapters[0] || ''),
        count: items.length,
        minutes: o.minutes != null && o.minutes !== '' ? Number(o.minutes) : null,
        order: o.order || null,
        title
      }
    };
  }

  function grade(q, given) {
    if (q.type === 'single' || q.type === 'judge') {
      return given != null && String(given) === String(q.answer);
    }
    if (q.type === 'multi') {
      const a = Array.isArray(q.answer) ? q.answer.slice().sort().join('|') : String(q.answer || '');
      const g = Array.isArray(given) ? given.slice().sort().join('|') : '';
      return a !== '' && a === g;
    }
    if (q.type === 'fill') {
      const v = U.norm(given);
      if (!v) return false;
      return (q.answer || []).some(a => U.norm(a) === v);
    }
    return null; // 简答题由自评决定
  }

  function answerText(q) {
    if (q.type === 'single' || q.type === 'judge') {
      const opt = q.options.find(o => o.key === q.answer);
      if (q.type === 'judge') return opt ? opt.text : (q.answer === 'T' ? '正确' : '错误');
      return opt ? opt.key + '. ' + opt.text : (q.answer || '—');
    }
    if (q.type === 'multi') {
      const keys = Array.isArray(q.answer) ? q.answer : [];
      return keys.length ? keys.join('、') : '—';
    }
    if (q.type === 'fill') return (q.answer || []).join(' / ') || '—';
    return q.answer || '—';
  }

  function givenText(q, given) {
    if (given == null || given === '' || (Array.isArray(given) && given.length === 0)) return '未作答';
    if (q.type === 'single' || q.type === 'judge') {
      const opt = q.options.find(o => o.key === given);
      if (q.type === 'judge') return opt ? opt.text : String(given);
      return opt ? opt.key + '. ' + opt.text : String(given);
    }
    if (q.type === 'multi') return given.join('、');
    return String(given);
  }

  function shuffleOptions(q) {
    if (!q.options || q.options.length <= 1) return q;
    const keys = q.options.map(o => o.key);
    const isLetter = keys.every(k => /^[A-H]$/.test(k));
    if (!isLetter) return q;
    const order = U.shuffle(q.options.map((o, i) => i));
    if (order.every((v, i) => v === i)) return q;
    const opts = order.map((i, idx) => ({ key: OPTION_KEYS[idx], text: q.options[i].text }));
    const remap = {};
    order.forEach((i, idx) => { remap[q.options[i].key] = OPTION_KEYS[idx]; });
    const answer = q.type === 'multi'
      ? q.answer.map(k => remap[k]).sort()
      : remap[q.answer];
    return Object.assign({}, q, { options: opts, answer });
  }

  const OPTION_KEYS = 'ABCDEFGH';

  function isAnswered(q, draft) {
    if (q.type === 'multi') return Array.isArray(draft) && draft.length > 0;
    if (q.type === 'fill' || q.type === 'short') return String(draft == null ? '' : draft).trim() !== '';
    return draft != null && draft !== '';
  }

  App.Quiz = {
    TYPES, MODES, PRACTICE_MODES,
    subjectChapters, sortByChapter,
    buildPool, availableCount, buildSession,
    grade, answerText, givenText, shuffleOptions, isAnswered
  };
})();
