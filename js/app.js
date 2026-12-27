/* 应用入口：路由、交互、练习/考试流程 */
(function () {
  const App = window.App;
  const U = App.util;
  const Store = App.Store;
  const Quiz = App.Quiz;
  const Views = App.Views;

  const PAGES = ['home', 'mock', 'setup', 'banks', 'wrong', 'settings'];

  function defaultSetup() {
    return { kind: 'practice', mode: 'random', subjectId: '', chapter: '', count: 20, minutes: '', order: 'random' };
  }

  const state = {
    page: 'home',
    setup: defaultSetup(),
    wrongTab: 'active',
    wrongSubject: '',
    quiz: null,
    result: null,
    resumePrompt: null
  };
  App.state = state;

  /* ---------- 路由与渲染 ---------- */

  function pageFromHash() {
    const h = location.hash.replace(/^#\/?/, '');
    return PAGES.includes(h) ? h : 'home';
  }

  function scrollTop() {
    window.scrollTo(0, 0);
  }

  function render() {
    if (state.page === 'quiz' && state.quiz && state.quiz.kind === 'practice' && !state.quiz.submitted) savePracticeDraft();
    const view = document.getElementById('view');
    if (!view) return;
    const resumeHTML = state.resumePrompt ? Views.resumePrompt(state.resumePrompt) : '';
    if (state.resumePrompt && !resumeHTML) state.resumePrompt = null;
    view.innerHTML = Views.render(state.page) + resumeHTML;
    document.querySelectorAll('[data-nav]').forEach(a => {
      a.classList.toggle('active', a.dataset.nav === state.page);
    });
    const cnt = document.getElementById('side-bank-count');
    if (cnt) cnt.textContent = App.bank.items.length + ' 题';
    const meta = document.getElementById('side-bank-meta');
    if (meta) meta.textContent = App.bank.subjects.length + ' 个学科' + (App.bank.meta.isDemo ? ' · 示例题库' : '');
  }

  function navigate(page) {
    if (!PAGES.includes(page)) page = 'home';
    state.resumePrompt = null;
    if (pageFromHash() === page) {
      state.quiz = null;
      state.result = null;
      state.page = page;
      render();
      scrollTop();
    } else {
      location.hash = '#' + page;
    }
  }

  function onHashChange() {
    if (state.page === 'quiz' && state.quiz && state.quiz.kind === 'practice' && !state.quiz.submitted) savePracticeDraft();
    state.page = pageFromHash();
    state.quiz = null;
    state.result = null;
    state.resumePrompt = null;
    render();
    scrollTop();
  }

  /* ---------- 学科与组卷入口 ---------- */

  function validSubject(id) {
    return App.bank.subjects.some(s => s.id === id);
  }

  function preferredSubject() {
    const ids = [state.setup.subjectId, Store.state.lastSubjectId, App.bank.subjects[0] && App.bank.subjects[0].id];
    for (const id of ids) if (validSubject(id)) return id;
    return '';
  }

  function subjectWithItems(mode) {
    const withItems = App.bank.subjects.filter(s => Quiz.availableCount(mode, { subjectId: s.id }) > 0);
    if (!withItems.length) return preferredSubject();
    const ids = [state.setup.subjectId, Store.state.lastSubjectId];
    for (const id of ids) if (withItems.some(s => s.id === id)) return id;
    return withItems[0].id;
  }

  function openSetup(patch) {
    const p = Object.assign({}, patch || {});
    const sid = validSubject(p.subjectId) ? p.subjectId : preferredSubject();
    state.setup = Object.assign(defaultSetup(), p, { subjectId: sid });
    if (sid) Store.rememberSubject(sid);
    if (state.setup.mode === 'chapter') {
      const chs = Quiz.subjectChapters(sid);
      if (!chs.includes(state.setup.chapter)) state.setup.chapter = chs[0] || '';
    }
    navigate('setup');
  }

  function openSetupFor(mode, extra) {
    const isExam = mode === 'exam';
    const patch = Object.assign({
      kind: isExam ? 'exam' : 'practice',
      mode: isExam ? 'random' : mode,
      subjectId: subjectWithItems(isExam ? 'exam' : mode),
      count: isExam || mode === 'random' ? 20 : 'all',
      chapter: '',
      minutes: '',
      order: 'random'
    }, extra || {});
    openSetup(patch);
  }

  /* ---------- 会话构建 ---------- */

  function emptyMsg(mode) {
    switch (mode) {
      case 'wrong': return '当前范围没有待攻克的错题';
      case 'highfreq': return '还没有错 2 次及以上的题，先去练练吧';
      case 'favorite': return '还没有收藏题目，做题时点星标即可收藏';
      case 'exam': return '当前学科没有可用于考试的题目';
      default: return '当前学科没有题目';
    }
  }

  /* ---------- 练习进度存档（每个学科一份） ---------- */

  function hasDraftProgress(quiz) {
    if (!quiz || !Array.isArray(quiz.states)) return false;
    if ((quiz.idx || 0) > 0) return true;
    return quiz.states.some(st => {
      if (!st || st.status !== 'idle') return true;
      const d = st.draft;
      return Array.isArray(d) ? d.length > 0 : String(d == null ? '' : d).trim() !== '';
    });
  }

  function makeDraft(quiz) {
    const items = quiz.items.map(it => {
      const base = App.bank.byId.get(it.q.id);
      if (base && base.q === it.q) return { id: it.q.id };
      return {
        id: it.q.id,
        q: {
          options: (it.q.options || []).map(o => ({ key: o.key, text: o.text })),
          answer: Array.isArray(it.q.answer) ? it.q.answer.slice() : it.q.answer
        }
      };
    });
    return {
      v: 1,
      subjectId: quiz.subjectId,
      savedAt: Date.now(),
      quiz: {
        idx: quiz.idx, kind: 'practice', mode: quiz.mode, title: quiz.title,
        subjectName: quiz.subjectName, chapter: quiz.chapter || '', order: quiz.order || null,
        subjectId: quiz.subjectId, startedAt: quiz.startedAt, from: quiz.from || 'home',
        opts: JSON.parse(JSON.stringify(quiz.opts || {})),
        states: JSON.parse(JSON.stringify(quiz.states)),
        items
      }
    };
  }

  function savePracticeDraft() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice' || quiz.submitted) return false;
    if (!validSubject(quiz.subjectId)) return false;
    if (!hasDraftProgress(quiz)) {
      if (Store.state.drafts && Object.prototype.hasOwnProperty.call(Store.state.drafts, quiz.subjectId)) Store.removeDraft(quiz.subjectId);
      return false;
    }
    return Store.saveDraft(makeDraft(quiz));
  }

  function readDraftQuiz(draft) {
    if (!draft || typeof draft !== 'object' || !draft.quiz || typeof draft.quiz !== 'object') return null;
    const saved = draft.quiz;
    if (!Array.isArray(saved.items) || !Array.isArray(saved.states)) return null;
    if (!saved.items.length || saved.items.length !== saved.states.length) return null;
    const sid = validSubject(draft.subjectId) ? draft.subjectId : '';
    if (!sid) return null;
    const items = [];
    for (const it of saved.items) {
      if (!it || !it.id) return null;
      const base = App.bank.byId.get(it.id);
      if (!base || base.subject.id !== sid) return null;
      let q = base.q;
      if (it.q && Array.isArray(it.q.options)) {
        q = Object.assign({}, base.q, {
          options: it.q.options.map(o => ({ key: o.key, text: o.text })),
          answer: Array.isArray(it.q.answer) ? it.q.answer.slice() : it.q.answer
        });
      }
      items.push({ q, subject: base.subject });
    }
    const modes = ['random', 'order', 'chapter', 'smart', 'wrong', 'highfreq', 'favorite', 'custom'];
    if (!modes.includes(saved.mode || 'random')) return null;
    const now = Date.now();
    const savedAt = Number(draft.savedAt) || now;
    const away = Math.max(0, now - savedAt);
    const idx = Math.max(0, Math.min(items.length - 1, Number(saved.idx) || 0));
    const states = saved.states.map(st => Object.assign({ status: 'idle', draft: null }, (st && typeof st === 'object') ? st : {}));
    const opts = (saved.opts && typeof saved.opts === 'object') ? Object.assign({}, saved.opts) : {};
    opts.subjectId = sid;
    return {
      items, states, idx, kind: 'practice', mode: saved.mode || 'random',
      title: saved.title || '练习',
      subjectName: saved.subjectName || ((App.bank.subjects.find(x => x.id === sid) || {}).name) || '所选学科',
      chapter: saved.chapter || '', order: saved.order || null, subjectId: sid,
      startedAt: (Number(saved.startedAt) || now) + away,
      deadline: null, minutes: null, opts, submitted: false,
      from: PAGES.includes(saved.from) ? saved.from : 'home', finishedAt: 0
    };
  }

  function targetSubjectFor(o) {
    if (!o || o.mode === 'exam') return '';
    if (Array.isArray(o.qids) && o.qids.length) {
      const ids = new Set(o.qids.map(id => { const it = App.bank.byId.get(id); return it ? it.subject.id : null; }).filter(Boolean));
      return ids.size === 1 ? [...ids][0] : '';
    }
    if (validSubject(o.subjectId)) return o.subjectId;
    if (o.subjectId && o.subjectId !== 'all') return '';
    return preferredSubject();
  }

  function resumeDraft(subjectId) {
    if (!subjectId) return false;
    const draft = Store.state.drafts && Store.state.drafts[subjectId];
    if (!draft) return false;
    const quiz = readDraftQuiz(draft);
    if (!quiz) {
      Store.removeDraft(subjectId);
      state.resumePrompt = null;
      render();
      U.toast('题库或存档已变化，这份未完成练习无法恢复');
      return false;
    }
    state.resumePrompt = null;
    state.quiz = quiz;
    state.result = null;
    state.page = 'quiz';
    render();
    scrollTop();
    U.toast('已继续上次练习');
    return true;
  }

  function startQuiz(opts) {
    const o = Object.assign({}, opts || {});
    const sid = targetSubjectFor(o);
    if (sid && Store.state.drafts && Store.state.drafts[sid]) {
      state.resumePrompt = { subjectId: sid, pending: o };
      render();
      return false;
    }
    return startQuizNow(o);
  }

  function startQuizNow(opts) {
    const o = Object.assign({}, opts || {});
    if (!o.qids) {
      if (!o.subjectId || o.subjectId === 'all' || !validSubject(o.subjectId)) o.subjectId = preferredSubject();
      if (o.subjectId) Store.rememberSubject(o.subjectId);
    }
    const from = state.page === 'result' ? 'home' : state.page;
    const session = Quiz.buildSession(o);
    if (!session.items.length) {
      U.toast(emptyMsg(o.mode));
      return false;
    }
    const settings = Store.state.settings;
    const items = session.items.map(it => {
      if (settings.shuffleOptions && ['single', 'multi'].includes(it.q.type) && it.q.options.length > 1) {
        return { q: Quiz.shuffleOptions(it.q), subject: it.subject };
      }
      return it;
    });
    const kind = o.mode === 'exam' ? 'exam' : 'practice';
    const minutes = o.mode === 'exam' && o.minutes ? Number(o.minutes) : null;
    const startedAt = Date.now();
    let subjectId = session.meta.subjectId;
    let subjectName = session.meta.subjectName;
    if (o.qids && o.qids.length) {
      const names = [...new Set(items.map(it => it.subject.name))];
      subjectName = names.length === 1 ? names[0] : '多学科';
      const sids = [...new Set(items.map(it => it.subject.id))];
      subjectId = sids.length === 1 ? sids[0] : session.meta.subjectId;
    }
    const quiz = {
      items,
      states: items.map(() => ({ status: 'idle', draft: null })),
      idx: 0,
      kind,
      mode: o.mode,
      title: session.meta.title,
      subjectName,
      chapter: session.meta.chapter || '',
      order: session.meta.order || null,
      subjectId,
      startedAt,
      deadline: minutes ? startedAt + minutes * 60000 : null,
      minutes,
      opts: Object.assign({}, o),
      submitted: false,
      from,
      finishedAt: 0
    };
    if (kind === 'practice' && validSubject(subjectId)) Store.removeDraft(subjectId);
    state.quiz = quiz;
    state.result = null;
    state.resumePrompt = null;
    state.page = 'quiz';
    render();
    scrollTop();
    return true;
  }

  function startMock(blueprintId) {
    const built = App.Mock.buildPaper(blueprintId);
    if (!built.ok) {
      U.toast(built.error || '暂时无法生成这套模拟卷');
      return false;
    }
    if (built.subjectId) Store.rememberSubject(built.subjectId);
    const settings = Store.state.settings;
    const items = built.items.map(it => {
      if (settings.shuffleOptions && ['single', 'multi'].includes(it.q.type) && it.q.options.length > 1) {
        return Object.assign({}, it, { q: Quiz.shuffleOptions(it.q) });
      }
      return it;
    });
    const startedAt = Date.now();
    const quiz = {
      items,
      states: items.map(() => ({ status: 'idle', draft: null })),
      idx: 0,
      kind: 'mock',
      mode: 'mock',
      blueprintId: built.blueprintId,
      scored: built.scored,
      title: built.title,
      subjectName: built.subjectName,
      subjectId: built.subjectId,
      chapter: '',
      order: null,
      sections: built.sections,
      totalScore: built.totalScore,
      objectiveFull: built.objectiveFull,
      subjectiveFull: built.subjectiveFull,
      startedAt,
      deadline: null,
      minutes: null,
      opts: { mock: true, blueprintId: built.blueprintId },
      submitted: false,
      from: state.page === 'result' || !PAGES.includes(state.page) ? 'mock' : state.page,
      finishedAt: 0
    };
    state.quiz = quiz;
    state.result = null;
    state.page = 'quiz';
    render();
    scrollTop();
    return true;
  }

  function startFromSetup() {
    const s = state.setup;
    if (s.kind === 'exam') {
      startQuiz({ mode: 'exam', subjectId: s.subjectId, count: s.count, minutes: s.minutes ? Number(s.minutes) : null, order: s.order });
    } else {
      startQuiz({ mode: s.mode, subjectId: s.subjectId, count: s.count, chapter: s.mode === 'chapter' ? s.chapter : undefined });
    }
  }

  /* ---------- 练习/考试逻辑 ---------- */

  function currentQuizState() {
    const quiz = state.quiz;
    return quiz ? quiz.states[quiz.idx] : null;
  }

  function onSelectOption(key) {
    const quiz = state.quiz;
    if (!quiz) return;
    const st = currentQuizState();
    if (!st || st.status !== 'idle') return;
    const q = quiz.items[quiz.idx].q;
    if (q.type === 'multi') {
      const arr = Array.isArray(st.draft) ? st.draft.slice() : [];
      const i = arr.indexOf(key);
      if (i >= 0) arr.splice(i, 1);
      else arr.push(key);
      st.draft = arr;
    } else {
      st.draft = key;
    }
    render();
  }

  function onSubmitPractice() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice') return;
    const st = currentQuizState();
    if (!st || st.status !== 'idle') return;
    const q = quiz.items[quiz.idx].q;
    if (!Quiz.isAnswered(q, st.draft)) {
      U.toast('请先作答');
      return;
    }
    if (q.type === 'short') {
      st.given = String(st.draft == null ? '' : st.draft).trim();
      st.status = 'pending';
      render();
      return;
    }
    if (q.type === 'fill') {
      const ok = Quiz.grade(q, st.draft) === true;
      if (ok) {
        st.given = String(st.draft == null ? '' : st.draft).trim();
        st.correct = true;
        st.skipped = false;
        st.status = 'done';
        Store.recordOutcome(q.id, true);
      } else {
        st.given = String(st.draft == null ? '' : st.draft).trim();
        st.status = 'pending';
      }
      render();
      return;
    }
    const correct = Quiz.grade(q, st.draft) === true;
    st.given = Array.isArray(st.draft) ? st.draft.slice() : st.draft;
    st.correct = correct;
    st.skipped = false;
    st.status = 'done';
    Store.recordOutcome(q.id, correct);
    render();
  }

  function onRevealAnswer() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice') return;
    const st = currentQuizState();
    if (!st || st.status !== 'idle') return;
    const q = quiz.items[quiz.idx].q;
    st.given = null;
    st.correct = false;
    st.skipped = true;
    st.status = 'done';
    Store.recordOutcome(q.id, false);
    render();
  }

  function onSelfVerdict(ok) {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice') return;
    const st = currentQuizState();
    if (!st || st.status !== 'pending') return;
    const q = quiz.items[quiz.idx].q;
    st.correct = !!ok;
    st.status = 'done';
    Store.recordOutcome(q.id, !!ok);
    render();
  }

  function nextPractice() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice') return;
    const st = currentQuizState();
    if (st.status !== 'done') {
      U.toast(st.status === 'pending' ? '请先完成自评' : '请先提交答案或看答案');
      return;
    }
    if (quiz.idx < quiz.items.length - 1) {
      quiz.idx++;
      render();
      scrollTop();
      return;
    }
    const pendingIdx = quiz.states.findIndex(s => s.status !== 'done');
    if (pendingIdx >= 0) {
      quiz.idx = pendingIdx;
      render();
      scrollTop();
      return;
    }
    finalizePractice();
  }

  function onNextQuestion() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.kind !== 'practice') {
      if (quiz.idx < quiz.items.length - 1) {
        quiz.idx++;
        render();
        scrollTop();
      } else {
        U.toast('已是最后一题，请交卷');
      }
      return;
    }
    nextPractice();
  }

  function onPrevQuestion() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.idx > 0) {
      quiz.idx--;
      render();
      scrollTop();
    }
  }

  function onJumpQuestion(i) {
    const quiz = state.quiz;
    if (!quiz) return;
    i = Number(i);
    if (!Number.isInteger(i) || i < 0 || i >= quiz.items.length) return;
    quiz.idx = i;
    render();
    scrollTop();
  }

  function buildResult(quiz, durationSec) {
    const items = quiz.items.map((item, i) => {
      const st = quiz.states[i];
      return {
        no: i + 1, q: item.q, subject: item.subject,
        given: st.given, correct: st.correct === true,
        skipped: !!st.skipped, status: st.status
      };
    });
    const graded = items.filter(x => x.status === 'done');
    const correct = graded.filter(x => x.correct).length;
    const total = items.length;
    return {
      quiz, kind: quiz.kind, total,
      correct, wrong: graded.length - correct,
      accuracy: graded.length ? Math.round(correct / graded.length * 100) : 0,
      durationSec, items
    };
  }

  function finalizePractice() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'practice') return;
    const unfinished = quiz.states.findIndex(s => s.status !== 'done');
    if (unfinished >= 0) {
      quiz.idx = unfinished;
      render();
      return;
    }
    quiz.finishedAt = Date.now();
    if (validSubject(quiz.subjectId)) Store.removeDraft(quiz.subjectId);
    const r = buildResult(quiz, Math.round((quiz.finishedAt - quiz.startedAt) / 1000));
    Store.recordSession({ kind: 'practice', mode: quiz.mode, title: quiz.title, subjectName: quiz.subjectName, total: r.total, correct: r.correct, durationSec: r.durationSec });
    state.result = r;
    state.page = 'result';
    render();
    scrollTop();
  }

  function finalizeExam(auto) {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'exam' || quiz.submitted) return;
    quiz.submitted = true;
    quiz.items.forEach((item, i) => {
      const st = quiz.states[i];
      const q = item.q;
      const answered = Quiz.isAnswered(q, st.draft);
      let correct = false;
      if (answered) correct = Quiz.grade(q, st.draft) === true;
      st.given = answered ? (Array.isArray(st.draft) ? st.draft.slice() : st.draft) : null;
      st.correct = correct;
      st.skipped = !answered;
      st.status = 'done';
      Store.recordOutcome(q.id, correct);
    });
    quiz.finishedAt = Date.now();
    const r = buildResult(quiz, Math.round((quiz.finishedAt - quiz.startedAt) / 1000));
    Store.recordSession({ kind: 'exam', mode: 'exam', title: quiz.title, subjectName: quiz.subjectName, total: r.total, correct: r.correct, durationSec: r.durationSec });
    state.result = r;
    state.page = 'result';
    render();
    scrollTop();
    if (auto) U.toast('时间到，已自动交卷');
  }

  function onSubmitExam() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'exam' || quiz.submitted) return;
    let unanswered = 0;
    quiz.states.forEach((s, i) => { if (!Quiz.isAnswered(quiz.items[i].q, s.draft)) unanswered++; });
    const msg = unanswered > 0
      ? '还有 ' + unanswered + ' 题未作答，未作答按错误计。确定交卷吗？'
      : '确定交卷吗？交卷后统一判分。';
    if (!confirm(msg)) return;
    finalizeExam(false);
  }

  function finalizeMock() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'mock' || quiz.submitted) return;
    quiz.submitted = true;
    quiz.items.forEach((item, i) => {
      const st = quiz.states[i];
      const q = item.q;
      const answered = Quiz.isAnswered(q, st.draft);
      st.given = answered ? (Array.isArray(st.draft) ? st.draft.slice() : st.draft) : null;
      st.skipped = !answered;
      if (item.subjective) {
        st.correct = null;
        st.status = 'submitted';
      } else {
        const correct = answered && Quiz.grade(q, st.draft) === true;
        st.correct = correct;
        st.status = 'done';
        Store.recordOutcome(q.id, correct);
      }
    });
    quiz.finishedAt = Date.now();
    const r = App.Mock.buildResult(quiz, Math.round((quiz.finishedAt - quiz.startedAt) / 1000));
    Store.recordSession({
      kind: 'mock', mode: 'mock', title: quiz.title, subjectName: quiz.subjectName,
      total: r.objectiveTotal, correct: r.objectiveCorrect, durationSec: r.durationSec
    });
    state.result = r;
    state.page = 'result';
    render();
    scrollTop();
  }

  function onSubmitMock() {
    const quiz = state.quiz;
    if (!quiz || quiz.kind !== 'mock' || quiz.submitted) return;
    let unanswered = 0;
    quiz.states.forEach((s, i) => { if (!Quiz.isAnswered(quiz.items[i].q, s.draft)) unanswered++; });
    const scored = quiz.scored !== false;
    const msg = unanswered > 0
      ? (scored
        ? '还有 ' + unanswered + ' 题未作答（未作答的客观题按 0 分计，主观题不计自动分）。确定交卷吗？'
        : '还有 ' + unanswered + ' 题未作答（未作答的客观题按答错计，主观题只对照参考答案）。确定交卷吗？')
      : (scored ? '确定交卷吗？交卷后客观题自动判分，主观题对照参考答案。' : '确定交卷吗？交卷后客观题自动判对错，主观题只对照参考答案。');
    if (!confirm(msg)) return;
    finalizeMock();
  }

  function onExitQuiz() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.kind === 'practice') {
      const had = hasDraftProgress(quiz);
      const ok = had ? savePracticeDraft() : false;
      const to = PAGES.includes(quiz.from) ? quiz.from : 'home';
      state.quiz = null;
      state.result = null;
      state.resumePrompt = null;
      navigate(to);
      if (!had) U.toast('已退出练习');
      else U.toast(ok ? '已自动保存练习进度，可随时回来继续' : '练习进度保存失败，请检查浏览器存储设置');
      return;
    }
    const ok = quiz.kind === 'mock'
      ? confirm('退出期末模拟？本次已作答的内容不会保存。')
      : confirm('退出模拟考试？本次已作答的内容不会保存。');
    if (!ok) return;
    const to = PAGES.includes(quiz.from) ? quiz.from : 'home';
    state.quiz = null;
    state.result = null;
    state.resumePrompt = null;
    navigate(to);
  }

  function onDiscardDraft(subjectId) {
    if (!subjectId) return;
    const draft = Store.state.drafts && Store.state.drafts[subjectId];
    if (!draft) return;
    const sub = App.bank.subjects.find(s => s.id === subjectId);
    if (!confirm('放弃「' + (sub ? sub.name : '该学科') + '」未完成的练习吗？放弃后无法恢复。')) return;
    Store.removeDraft(subjectId);
    state.resumePrompt = null;
    render();
    U.toast('已放弃未完成的练习');
  }

  function onRetryWrong() {
    const r = state.result;
    if (!r) return;
    const ids = r.items.filter(x => !x.correct).map(x => x.q.id);
    if (!ids.length) {
      U.toast('本次没有错题');
      return;
    }
    startQuiz({ mode: 'custom', qids: ids, title: '本次错题重练' });
  }

  function onAgain() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.kind === 'mock') {
      startMock(quiz.blueprintId);
      return;
    }
    startQuiz(Object.assign({}, quiz.opts));
  }

  /* ---------- 数据备份 ---------- */

  function onExport() {
    const d = new Date();
    const name = '期末刷题-进度备份-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
    U.download(name, JSON.stringify(Store.exportData(), null, 2), 'application/json');
    U.toast('已导出备份，请妥善保存文件');
  }

  function onImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      let obj;
      try {
        obj = JSON.parse(String(reader.result));
      } catch (e) {
        U.toast('文件不是有效的 JSON');
        return;
      }
      if (!confirm('导入备份会覆盖当前所有进度（错题本、收藏、统计、设置、未完成的练习存档），确定继续？')) return;
      const res = Store.importData(obj);
      if (!res.ok) {
        U.toast(res.error || '导入失败');
        return;
      }
      state.quiz = null;
      state.result = null;
      state.resumePrompt = null;
      render();
      U.toast('已导入备份');
    };
    reader.onerror = () => U.toast('读取文件失败');
    reader.readAsText(file, 'utf-8');
  }

  function onClearData() {
    if (!confirm('确定清空全部学习记录吗？错题本、收藏、答题统计、未完成的练习存档都会被删除，且无法恢复（题库不受影响）。建议先导出备份。')) return;
    Store.clearLearning();
    state.quiz = null;
    state.result = null;
    state.resumePrompt = null;
    render();
    U.toast('已清空学习记录');
  }

  /* ---------- 动作分发 ---------- */

  function onAction(action, el) {
    const id = el.dataset.id;
    switch (action) {
      case 'quick-start':
        openSetupFor('random');
        break;
      case 'start-mock':
        startMock(el.dataset.id);
        break;
      case 'go-exam':
        openSetupFor('exam');
        break;
      case 'setup-subject':
        openSetup({ subjectId: id });
        break;
      case 'subject-random':
        startQuiz({ mode: 'random', subjectId: id, count: 20 });
        break;
      case 'subject-all':
        startQuiz({ mode: 'order', subjectId: id, count: 'all' });
        break;
      case 'subject-exam':
        openSetup({ kind: 'exam', subjectId: id });
        break;
      case 'select-kind':
        state.setup.kind = el.dataset.kind === 'exam' ? 'exam' : 'practice';
        render();
        break;
      case 'select-subject': {
        const sid = el.dataset.id;
        if (!validSubject(sid)) break;
        state.setup.subjectId = sid;
        Store.rememberSubject(sid);
        if (state.setup.mode === 'chapter') {
          const chs = Quiz.subjectChapters(sid);
          if (!chs.includes(state.setup.chapter)) state.setup.chapter = chs[0] || '';
        }
        render();
        break;
      }
      case 'select-chapter':
        state.setup.chapter = el.dataset.chapter || '';
        render();
        break;
      case 'select-mode': {
        const m = el.dataset.mode;
        state.setup.mode = m;
        if (['order', 'chapter', 'wrong', 'highfreq', 'favorite'].includes(m)) state.setup.count = 'all';
        else if (state.setup.count === 'all') state.setup.count = 20;
        if (m === 'chapter') {
          const chs = Quiz.subjectChapters(state.setup.subjectId);
          if (!chs.includes(state.setup.chapter)) state.setup.chapter = chs[0] || '';
        }
        render();
        break;
      }
      case 'select-count': {
        const v = el.dataset.value;
        state.setup.count = v === 'all' ? 'all' : Number(v);
        render();
        break;
      }
      case 'select-minutes': {
        const v = el.dataset.value;
        state.setup.minutes = v === 'none' ? '' : Number(v);
        render();
        break;
      }
      case 'select-order':
        state.setup.order = el.dataset.value === 'order' ? 'order' : 'random';
        render();
        break;
      case 'start-practice':
        startFromSetup();
        break;
      case 'resume-practice':
        resumeDraft(id);
        break;
      case 'discard-draft':
        onDiscardDraft(id);
        break;
      case 'resume-prompt-continue': {
        const p = state.resumePrompt;
        if (p) resumeDraft(p.subjectId);
        break;
      }
      case 'resume-prompt-restart': {
        const p = state.resumePrompt;
        if (!p) break;
        state.resumePrompt = null;
        if (!startQuizNow(p.pending)) render();
        break;
      }
      case 'resume-prompt-cancel':
        state.resumePrompt = null;
        render();
        break;
      case 'exit-quiz':
        onExitQuiz();
        break;
      case 'select-option':
        onSelectOption(el.dataset.key);
        break;
      case 'submit-answer':
        onSubmitPractice();
        break;
      case 'reveal-answer':
        onRevealAnswer();
        break;
      case 'self-verdict':
        onSelfVerdict(el.dataset.ok === '1');
        break;
      case 'next-question':
        onNextQuestion();
        break;
      case 'prev-question':
        onPrevQuestion();
        break;
      case 'jump-question':
        onJumpQuestion(el.dataset.i);
        break;
      case 'submit-exam':
        onSubmitExam();
        break;
      case 'submit-mock':
        onSubmitMock();
        break;
      case 'retry-wrong':
        onRetryWrong();
        break;
      case 'again-quiz':
        onAgain();
        break;
      case 'go-home':
        state.quiz = null;
        state.result = null;
        navigate('home');
        break;
      case 'go-mock':
        state.quiz = null;
        state.result = null;
        navigate('mock');
        break;
      case 'toggle-fav': {
        const on = Store.toggleFavorite(id);
        render();
        U.toast(on ? '已收藏' : '已取消收藏');
        break;
      }
      case 'quick-practice': {
        const m = el.dataset.mode;
        openSetupFor(m);
        break;
      }
      case 'wrong-tab':
        state.wrongTab = el.dataset.tab || 'active';
        render();
        break;
      case 'wrong-subject':
        state.wrongSubject = el.dataset.id || '';
        if (state.wrongSubject) Store.rememberSubject(state.wrongSubject);
        render();
        break;
      case 'practice-wrong':
        startQuiz({ mode: 'wrong', subjectId: state.wrongSubject, count: 'all' });
        break;
      case 'practice-highfreq':
        startQuiz({ mode: 'highfreq', subjectId: state.wrongSubject, count: 'all' });
        break;
      case 'practice-favorites':
        startQuiz({ mode: 'favorite', subjectId: state.wrongSubject, count: 'all' });
        break;
      case 'practice-one':
        startQuiz({ mode: 'custom', qids: [id], title: '单题练习' });
        break;
      case 'master':
        Store.markMastered(id);
        render();
        U.toast('已归入「已掌握」');
        break;
      case 'unmaster':
        Store.unmarkMastered(id);
        render();
        U.toast('已恢复为待攻克');
        break;
      case 'remove-wrong':
        Store.removeWrong(id);
        render();
        U.toast('已移出错题本');
        break;
      case 'toggle-setting': {
        const key = el.dataset.key;
        const on = Store.toggleSetting(key);
        render();
        U.toast(on ? '已开启' : '已关闭');
        break;
      }
      case 'export-data':
        onExport();
        break;
      case 'import-data': {
        const input = document.getElementById('import-file');
        if (input) input.click();
        break;
      }
      case 'clear-data':
        onClearData();
        break;
      default:
        break;
    }
  }

  /* ---------- 事件绑定 ---------- */

  function onClickBubble(e) {
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled) return;
    e.preventDefault();
    onAction(el.dataset.action, el);
  }

  function captureNavClick(e) {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const target = a.getAttribute('href').replace(/^#\/?/, '');
    if (!PAGES.includes(target)) return;
    const inQuiz = state.page === 'quiz' && state.quiz;
    const inResult = state.page === 'result' && state.result;
    if (!inQuiz && !inResult) return;
    if (inQuiz) {
      const quiz = state.quiz;
      if (quiz.kind === 'practice') {
        savePracticeDraft();
      } else {
        const ok = quiz.kind === 'mock'
          ? confirm('退出期末模拟？本次已作答的内容不会保存。')
          : confirm('离开模拟考试？本次已作答的内容不会保存。');
        if (!ok) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
    }
    e.preventDefault();
    state.quiz = null;
    state.result = null;
    state.resumePrompt = null;
    state.page = target;
    if (pageFromHash() !== target) {
      try {
        history.replaceState(null, '', '#' + target);
      } catch (err) {
        location.hash = '#' + target;
      }
    }
    render();
    scrollTop();
  }

  function onInput(e) {
    const el = e.target;
    if (!el || el.id !== 'answer-input') return;
    const quiz = state.quiz;
    if (!quiz || state.page !== 'quiz') return;
    const st = currentQuizState();
    if (!st || st.status !== 'idle') return;
    st.draft = el.value;
    const btn = document.querySelector('[data-action="submit-answer"]');
    if (btn) btn.disabled = !Quiz.isAnswered(quiz.items[quiz.idx].q, st.draft);
    if (quiz.kind === 'practice') savePracticeDraft();
    if (quiz.kind !== 'practice') {
      let answered = 0;
      quiz.states.forEach((s, j) => { if (Quiz.isAnswered(quiz.items[j].q, s.draft)) answered++; });
      const qs = document.querySelector('.quiz-status .qs');
      if (qs) qs.textContent = '已答 ' + answered + '/' + quiz.items.length;
      const bar = document.querySelector('.progress > div');
      if (bar) bar.style.width = U.pct(answered, quiz.items.length) + '%';
      const mockCount = document.getElementById('mock-answered');
      if (mockCount) mockCount.textContent = answered;
      document.querySelectorAll('.snum').forEach(sn => {
        const j = parseInt(sn.dataset.i, 10);
        const sj = quiz.states[j];
        if (sj) sn.classList.toggle('done', Quiz.isAnswered(quiz.items[j].q, sj.draft));
      });
    }
  }

  function onChange(e) {
    const el = e.target;
    if (!el) return;
    if (el.id === 'count-input') {
      const v = parseInt(el.value, 10);
      state.setup.count = Number.isFinite(v) && v >= 1 ? Math.min(v, 999) : 20;
      render();
    } else if (el.id === 'minutes-input') {
      const v = parseInt(el.value, 10);
      state.setup.minutes = Number.isFinite(v) && v >= 1 ? Math.min(v, 600) : '';
      render();
    } else if (el.id === 'import-file') {
      onImportFile(el.files && el.files[0]);
      el.value = '';
    }
  }

  function onKeydown(e) {
    if (state.resumePrompt) {
      if (e.key === 'Escape') {
        e.preventDefault();
        state.resumePrompt = null;
        render();
      }
      return;
    }
    if (state.page !== 'quiz' || !state.quiz) return;
    if (e.isComposing || e.keyCode === 229) return;
    const quiz = state.quiz;
    const st = quiz.states[quiz.idx];
    const q = quiz.items[quiz.idx].q;
    const target = e.target;
    const tag = target && target.tagName;
    const typing = tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT';

    if (typing) {
      if (quiz.kind === 'practice' && st.status === 'idle') {
        if (q.type === 'fill' && e.key === 'Enter') {
          e.preventDefault();
          onSubmitPractice();
        } else if (q.type === 'short' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onSubmitPractice();
        }
      }
      return;
    }
    if (tag === 'BUTTON' || tag === 'A' || e.ctrlKey || e.metaKey || e.altKey) return;

    const pick = k => {
      if (k >= '1' && k <= '9') return Number(k) - 1;
      if (/^[a-h]$/i.test(k)) return 'abcdefgh'.indexOf(k.toLowerCase());
      return -1;
    };
    const key = e.key;

    if (quiz.kind !== 'practice') {
      const idx = pick(key);
      if (idx >= 0 && idx < q.options.length) {
        e.preventDefault();
        onSelectOption(q.options[idx].key);
        return;
      }
      if (key === 'ArrowRight') { e.preventDefault(); onNextQuestion(); }
      else if (key === 'ArrowLeft') { e.preventDefault(); onPrevQuestion(); }
      return;
    }

    if (st.status === 'idle') {
      const idx = pick(key);
      if (idx >= 0 && idx < q.options.length) {
        e.preventDefault();
        onSelectOption(q.options[idx].key);
        return;
      }
      if (key === 'Enter') {
        e.preventDefault();
        onSubmitPractice();
      }
    } else if (st.status === 'done') {
      if (key === 'Enter' || key === 'ArrowRight') {
        e.preventDefault();
        onNextQuestion();
      } else if (key === 'ArrowLeft') {
        e.preventDefault();
        onPrevQuestion();
      }
    }
  }

  function onBeforeUnload(e) {
    if (state.page === 'quiz' && state.quiz && !state.quiz.submitted) {
      if (state.quiz.kind === 'practice') {
        savePracticeDraft();
        return;
      }
      e.preventDefault();
      e.returnValue = '';
    }
  }

  function onPageHide() {
    if (state.page === 'quiz' && state.quiz && state.quiz.kind === 'practice' && !state.quiz.submitted) savePracticeDraft();
  }

  function onVisibilityChange() {
    if (document.hidden) onPageHide();
  }

  /* ---------- 计时器 ---------- */

  function tick() {
    if (state.page !== 'quiz' || !state.quiz) return;
    const quiz = state.quiz;
    const el = document.getElementById('quiz-timer');
    if (!el) return;
    if (quiz.kind === 'exam' && quiz.deadline) {
      const remain = Math.max(0, Math.floor((quiz.deadline - Date.now()) / 1000));
      el.textContent = '剩余 ' + U.fmtClock(remain);
      el.classList.toggle('urgent', remain <= 60);
      if (remain <= 0 && !quiz.submitted) finalizeExam(true);
    } else {
      el.textContent = '用时 ' + U.fmtClock(Math.ceil((Date.now() - quiz.startedAt) / 1000));
    }
  }

  /* ---------- 启动 ---------- */

  function boot() {
    document.addEventListener('click', onClickBubble);
    document.addEventListener('click', captureNavClick, true);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKeydown);
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);

    Store.init();
    state.page = pageFromHash();
    if (!location.hash) {
      try { history.replaceState(null, '', '#' + state.page); } catch (e) { /* ignore */ }
    }
    render();
    setInterval(tick, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
