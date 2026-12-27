/* 页面渲染 */
(function () {
  const App = window.App;
  const U = App.util;
  const Quiz = App.Quiz;
  const Mock = App.Mock;
  const esc = U.esc;
  const rich = U.rich;
  const icon = U.icon;

  const Views = {};

  /* ============ 小部件 ============ */

  function pageHead(eyebrow, title, desc) {
    return '<header class="page-head"><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' +
      (desc ? '<p class="page-desc">' + esc(desc) + '</p>' : '') + '</header>';
  }

  function typeBadge(q) {
    const t = Quiz.TYPES[q.type] || { short: q.type };
    return '<span class="badge type-' + esc(q.type) + '">' + esc(t.short) + '</span>';
  }

  function chapterBadge(q) {
    return q.chapter ? '<span class="badge chapter">' + esc(q.chapter) + '</span>' : '';
  }

  function starBtn(q) {
    const fav = !!App.Store.state.favorites[q.id];
    const label = fav ? '取消收藏' : '收藏题目';
    return '<button type="button" class="icon-btn star' + (fav ? ' on' : '') + '" data-action="toggle-fav" data-id="' + esc(q.id) + '" title="' + label + '" aria-label="' + label + '">' + icon('star') + '</button>';
  }

  function ring(p, inner, color) {
    p = Math.max(0, Math.min(100, p || 0));
    return '<div class="ring" style="--p:' + p + ';--ring-color:' + (color || 'var(--primary)') + '"><div class="ring-inner">' + inner + '</div></div>';
  }

  function emptyBlock(iconName, title, desc, actionHTML) {
    return '<div class="empty"><div class="empty-ic">' + icon(iconName) + '</div><strong>' + esc(title) + '</strong>' +
      (desc ? '<p>' + esc(desc) + '</p>' : '') + (actionHTML || '') + '</div>';
  }

  function demoBanner() {
    return '<div class="notice demo"><span class="notice-ic">' + icon('alert') + '</span>' +
      '<div class="notice-body"><strong>当前是示例题库</strong><span>先体验完整流程；换成你的真实题库后这段提示会自动消失。</span></div>' +
      '<a href="#settings" class="link">查看说明</a></div>';
  }

  /* ============ 练习进度存档 ============ */

  function savedTimeLabel(ts) {
    const n = Number(ts);
    if (!n) return '';
    const d = new Date(n);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function draftInfo(draft, subject) {
    const q = draft && draft.quiz;
    if (!q || !Array.isArray(q.items) || !Array.isArray(q.states) || !q.items.length) return null;
    const total = q.items.length;
    const done = q.states.filter(s => s && s.status === 'done').length;
    const pending = q.states.filter(s => s && s.status === 'pending').length;
    const idx = Math.min(total, Math.max(1, (Number(q.idx) || 0) + 1));
    const modeLabel = (Quiz.MODES[q.mode] && Quiz.MODES[q.mode].label) || '练习';
    const subName = (subject && subject.name) || q.subjectName || '所选学科';
    const color = (subject && subject.color) || '#1f6f5c';
    const line = modeLabel + ' · 已完成 ' + done + '/' + total + ' 题 · 停在第 ' + idx + ' 题' + (pending ? '（待自评 ' + pending + ' 题）' : '');
    return { total, done, pending, idx, modeLabel, subName, color, line, savedText: savedTimeLabel(draft.savedAt) };
  }

  function resumeSectionHTML() {
    const drafts = App.Store.state.drafts || {};
    const rows = [];
    App.bank.subjects.forEach(sub => {
      const info = draftInfo(drafts[sub.id], sub);
      if (!info) return;
      rows.push('<div class="resume-item" style="--sc:' + esc(info.color) + '">' +
        '<span class="resume-ic">' + icon('rotate') + '</span>' +
        '<div class="resume-main"><strong>' + esc(info.subName) + ' · 未完成的练习</strong><small>' + esc(info.line) + (info.savedText ? ' · 上次保存 ' + esc(info.savedText) : '') + '</small></div>' +
        '<div class="resume-actions">' +
        '<button class="btn primary sm" data-action="resume-practice" data-id="' + esc(sub.id) + '">' + icon('play') + '继续练习</button>' +
        '<button class="btn ghost sm" data-action="discard-draft" data-id="' + esc(sub.id) + '">放弃</button>' +
        '</div></div>');
    });
    if (!rows.length) return '';
    return '<section class="resume-panel"><div class="section-head"><h2>继续上次练习</h2><span class="muted-note">每个学科保留 1 份未完成进度</span></div>' +
      '<div class="resume-list">' + rows.join('') + '</div></section>';
  }

  function resumeCardHTML(subjectId, subject) {
    const drafts = App.Store.state.drafts || {};
    const info = draftInfo(drafts[subjectId], subject);
    if (!info) return '';
    return '<section class="resume-card" style="--sc:' + esc(info.color) + '">' +
      '<span class="resume-ic">' + icon('rotate') + '</span>' +
      '<div class="resume-main"><strong>' + esc(info.subName) + ' · 有未完成的练习</strong><small>' + esc(info.line) + (info.savedText ? ' · 上次保存 ' + esc(info.savedText) : '') + '</small></div>' +
      '<div class="resume-actions">' +
      '<button class="btn primary sm" data-action="resume-practice" data-id="' + esc(subjectId) + '">' + icon('play') + '继续上次练习</button>' +
      '<button class="btn ghost sm" data-action="discard-draft" data-id="' + esc(subjectId) + '">放弃存档</button>' +
      '</div></section>';
  }

  Views.resumePrompt = function (p) {
    if (!p || !p.subjectId) return '';
    const sub = App.bank.subjects.find(s => s.id === p.subjectId) || {};
    const drafts = App.Store.state.drafts || {};
    const info = draftInfo(drafts[p.subjectId], sub);
    if (!info) return '';
    const pendingLabel = p.pending && Quiz.MODES[p.pending.mode] ? Quiz.MODES[p.pending.mode].label : '';
    return '<div class="modal-mask">' +
      '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="resume-modal-title">' +
      '<div class="modal-head"><span class="resume-ic">' + icon('rotate') + '</span><div><p class="eyebrow">未完成的练习</p><h2 id="resume-modal-title">' + esc(info.subName) + '</h2></div></div>' +
      '<div class="modal-meta">' + icon('book') + '<span>' + esc(info.line) + (info.savedText ? ' · 上次保存 ' + esc(info.savedText) : '') + '</span></div>' +
      '<p class="modal-desc">这个学科有一份自动保存的练习进度' + (pendingLabel ? '，而你现在想开始「' + esc(pendingLabel) + '」' : '') + '。要继续上次的进度，还是放弃它、按刚才的选择重新开始？</p>' +
      '<div class="modal-actions">' +
      '<button class="btn primary" data-action="resume-prompt-continue">' + icon('play') + '继续上次练习</button>' +
      '<button class="btn" data-action="resume-prompt-restart">' + icon('rotate') + '重新开始</button>' +
      '<button class="btn ghost" data-action="resume-prompt-cancel">取消</button>' +
      '</div>' +
      '<p class="modal-note">「继续上次练习」会保留原来的模式、题量和已答内容；「重新开始」会放弃这份旧进度，按刚才的选择开始新练习。</p>' +
      '</div></div>';
  };

  /* ============ 题目作答区 ============ */

  function optionsHTML(q, given, o) {
    o = o || {};
    const revealed = !!o.revealed;
    return '<div class="options">' + q.options.map(opt => {
      const isAns = q.type === 'multi' ? (q.answer || []).includes(opt.key) : q.answer === opt.key;
      let sel;
      if (q.type === 'multi') sel = Array.isArray(given) && given.includes(opt.key);
      else sel = given === opt.key;
      let cls = 'opt';
      if (!revealed && sel) cls += ' sel';
      if (revealed) {
        cls += ' disabled';
        if (isAns) cls += ' correct';
        else if (sel) cls += ' wrong';
        else cls += ' dim';
      }
      const mark = revealed ? (isAns ? '<span class="opt-mark ok">' + icon('check') + '</span>' : (sel ? '<span class="opt-mark bad">' + icon('x') + '</span>' : '')) : '';
      const keyLabel = q.type === 'judge' ? (opt.key === 'T' ? '对' : '错') : opt.key;
      return '<button type="button" class="' + cls + '" data-action="select-option" data-key="' + esc(opt.key) + '"' + (revealed ? ' disabled' : '') + '>' +
        '<span class="opt-key">' + esc(keyLabel) + '</span><span class="opt-text">' + rich(opt.text) + '</span>' + mark + '</button>';
    }).join('') + '</div>';
  }

  function answerAreaHTML(q, st, given, revealed, placeholder) {
    if (['single', 'multi', 'judge'].includes(q.type)) {
      return optionsHTML(q, given, { revealed });
    }
    const val = revealed ? (st.given == null ? '' : st.given) : (st.draft == null ? '' : st.draft);
    const isShort = q.type === 'short';
    const ph = placeholder || (isShort ? '写下你的答案，提交后对照参考答案自评…' : '输入答案…');
    return '<textarea id="answer-input" class="answer-input' + (isShort ? ' tall' : '') + '" rows="' + (isShort ? 4 : 1) + '" placeholder="' + esc(ph) + '"' + (revealed ? ' disabled' : '') + '>' + esc(val) + '</textarea>';
  }

  function explHTML(q) {
    if (!q.explanation) return '<div class="expl empty">' + icon('lightbulb') + '题库暂未提供解析</div>';
    return '<div class="expl"><div class="expl-label">' + icon('lightbulb') + '解析</div><div class="expl-body">' + rich(q.explanation) + '</div></div>';
  }

  function answerSummaryHTML(q, given, skipped) {
    return '<div class="ans-summary">' +
      '<div class="ans-line"><span class="ans-label">你的答案</span><span class="ans-val">' + (skipped ? '未作答' : rich(Quiz.givenText(q, given))) + '</span></div>' +
      '<div class="ans-line"><span class="ans-label">正确答案</span><span class="ans-val correct">' + rich(Quiz.answerText(q)) + '</span></div>' +
      '</div>';
  }

  function reviewItem(q, subject, given, correct, skipped, no) {
    return '<article class="review-item ' + (correct ? 'ok' : 'bad') + '">' +
      '<div class="ri-head">' + (no != null ? '<span class="ri-no">' + no + '.</span>' : '') +
      typeBadge(q) + chapterBadge(q) +
      (subject ? '<span class="ri-subj">' + esc(subject.name) + '</span>' : '') +
      '<span class="ri-result ' + (correct ? 'ok' : 'bad') + '">' + (correct ? icon('check') + '正确' : icon('x') + (skipped ? '未作答' : '错误')) + '</span></div>' +
      '<div class="ri-stem">' + rich(q.stem) + '</div>' +
      (q.options.length ? optionsHTML(q, given, { revealed: true }) : '') +
      answerSummaryHTML(q, given, skipped) +
      (q.explanation ? explHTML(q) : '') +
      '</article>';
  }

  /* ============ 首页 ============ */

  function subjectCard(s) {
    const st = App.Store.state;
    let done = 0, seen = 0, correct = 0;
    s.questions.forEach(q => {
      const x = st.qstats[q.id];
      if (x && x.seen > 0) { done++; seen += x.seen; correct += x.correct || 0; }
    });
    const p = U.pct(done, s.questions.length);
    const acc = seen ? Math.round(correct / seen * 100) : null;
    return '<article class="subject-card" style="--sc:' + s.color + '">' +
      '<div class="sc-top"><div class="sc-name"><span class="dot" style="background:' + s.color + '"></span><h3>' + esc(s.name) + '</h3></div>' +
      '<span class="sc-count">' + s.questions.length + ' 题</span></div>' +
      '<div class="sc-bar"><div style="width:' + p + '%;background:' + s.color + '"></div></div>' +
      '<div class="sc-meta"><span>已练 ' + done + '/' + s.questions.length + '</span><span>' + (acc == null ? '尚未练习' : '正确率 ' + acc + '%') + '</span></div>' +
      '<div class="sc-foot">' +
      '<button class="btn primary sm" data-action="setup-subject" data-id="' + esc(s.id) + '">开始刷题 ' + icon('arrowRight') + '</button>' +
      '<button class="btn ghost sm" data-action="subject-all" data-id="' + esc(s.id) + '">全部题目</button>' +
      '</div></article>';
  }

  Views.home = function () {
    const st = App.Store.state;
    const bank = App.bank;
    const total = bank.items.length;
    let seen = 0, seenSum = 0, correctSum = 0;
    bank.items.forEach(({ q }) => {
      const s = st.qstats[q.id];
      if (s && (s.seen || 0) > 0) { seen++; seenSum += s.seen || 0; correctSum += s.correct || 0; }
    });
    const acc = seenSum ? Math.round(correctSum / seenSum * 100) : 0;
    let wrongActive = 0, high = 0, favs = 0;
    bank.items.forEach(({ q }) => {
      const w = st.wrong[q.id];
      if (w && !w.masteredAt) { wrongActive++; if ((w.count || 0) >= 2) high++; }
      if (st.favorites[q.id]) favs++;
    });
    const now = new Date();
    const week = '日一二三四五六'[now.getDay()];
    const dateStr = (now.getMonth() + 1) + '月' + now.getDate() + '日 周' + week;
    const h = now.getHours();
    const greet = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好';

    const subjectGrid = bank.subjects.length
      ? bank.subjects.map(subjectCard).join('')
      : emptyBlock('book', '题库还是空的', '导入题库文件后，这里会显示各学科。', '');

    return '<div class="page home">' +
      '<header class="hero"><div class="hero-copy">' +
      '<p class="eyebrow">' + greet + ' · ' + dateStr + '</p>' +
      '<h1>把题库，练成你的分数。</h1>' +
      '<p class="hero-sub">随机抽题、按章节练习、错题重练，也可以按期末题型做一套完整模拟卷。答案解析随时可看，错题自动收集。</p>' +
      '<div class="hero-actions">' +
      '<button class="btn primary" data-action="quick-start">' + icon('play') + '开始随机练习</button>' +
      '<a class="btn" href="#mock">' + icon('award') + '期末模拟</a>' +
      '<button class="btn ghost" data-action="go-exam">' + icon('award') + '模拟考试</button>' +
      '<a class="btn ghost" href="#setup">自定义组卷</a>' +
      '</div></div>' +
      '<div class="hero-side">' + ring(acc, '<strong>' + acc + '%</strong><span>正确率</span>', 'var(--primary)') +
      '<p class="hero-side-cap">' + (seenSum ? '已作答 ' + seen + ' / ' + total + ' 题' : '还没有开始练习') + '</p></div>' +
      '</header>' +
      (bank.meta.isDemo ? demoBanner() : '') +
      resumeSectionHTML() +
      '<section class="stat-grid">' +
      '<div class="stat"><span class="stat-label">题库总量</span><strong class="stat-value">' + total + '</strong><span class="stat-sub">' + bank.subjects.length + ' 个学科</span></div>' +
      '<div class="stat"><span class="stat-label">已作答</span><strong class="stat-value">' + seen + '</strong><span class="stat-sub">累计 ' + seenSum + ' 次</span></div>' +
      '<div class="stat"><span class="stat-label">正确率</span><strong class="stat-value">' + acc + '%</strong><span class="stat-sub">答对 ' + correctSum + ' 次</span></div>' +
      '<div class="stat"><span class="stat-label">错题待攻克</span><strong class="stat-value">' + wrongActive + '</strong><span class="stat-sub">高频 ' + high + ' 题</span></div>' +
      '</section>' +
      '<section class="quick-grid">' +
      '<button class="quick-item" data-action="quick-practice" data-mode="wrong"' + (wrongActive ? '' : ' disabled') + '>' +
      '<span class="qi-icon">' + icon('alert') + '</span><span class="qi-main"><strong>错题重练</strong><small>错题本里待攻克的题</small></span>' +
      '<span class="qi-count">' + wrongActive + ' 题</span>' + icon('chevronRight') + '</button>' +
      '<button class="quick-item" data-action="quick-practice" data-mode="highfreq"' + (high ? '' : ' disabled') + '>' +
      '<span class="qi-icon">' + icon('flag') + '</span><span class="qi-main"><strong>高频错题</strong><small>错两次及以上的题</small></span>' +
      '<span class="qi-count">' + high + ' 题</span>' + icon('chevronRight') + '</button>' +
      '<button class="quick-item" data-action="quick-practice" data-mode="favorite"' + (favs ? '' : ' disabled') + '>' +
      '<span class="qi-icon">' + icon('star') + '</span><span class="qi-main"><strong>收藏题</strong><small>你收藏的题目</small></span>' +
      '<span class="qi-count">' + favs + ' 题</span>' + icon('chevronRight') + '</button>' +
      '</section>' +
      '<section class="section"><div class="section-head"><h2>按学科练习</h2><a class="link" href="#banks">题库一览 ' + icon('chevronRight') + '</a></div>' +
      '<div class="subject-grid">' + subjectGrid + '</div></section>' +
      '<footer class="page-foot">进度保存在本机浏览器 · 换设备前请在「设置」里导出备份</footer>' +
      '</div>';
  };

  /* ============ 组卷 ============ */

  function normalizeSetup() {
    const s = App.state.setup;
    const bank = App.bank;
    if (!bank.subjects.some(x => x.id === s.subjectId)) {
      const last = App.Store.state.lastSubjectId;
      s.subjectId = bank.subjects.some(x => x.id === last) ? last : (bank.subjects[0] ? bank.subjects[0].id : '');
    }
    if (!s.subjectId) s.subjectId = '';
    if (!['practice', 'exam'].includes(s.kind)) s.kind = 'practice';
    if (s.kind === 'practice') {
      if (!Quiz.PRACTICE_MODES.includes(s.mode)) s.mode = 'random';
      if (s.mode === 'chapter') {
        const chs = Quiz.subjectChapters(s.subjectId);
        if (!chs.includes(s.chapter)) s.chapter = chs[0] || '';
      }
    }
    if (s.count !== 'all' && !(Number(s.count) >= 1)) s.count = 20;
    if (s.count !== 'all' && Number(s.count) > 999) s.count = 999;
    if (s.minutes !== '' && !(Number(s.minutes) >= 1)) s.minutes = '';
    if (!['random', 'order'].includes(s.order)) s.order = 'random';
  }

  Views.setup = function () {
    normalizeSetup();
    const s = App.state.setup;
    const bank = App.bank;
    const isExam = s.kind === 'exam';
    const mode = isExam ? 'exam' : s.mode;
    const chapterMode = !isExam && mode === 'chapter';
    const chapterFilter = chapterMode && s.chapter ? { chapter: s.chapter } : {};
    const countFor = (m, sid, extra) => Quiz.availableCount(m, Object.assign({ subjectId: sid || s.subjectId }, extra || {}));
    const poolSize = chapterMode && s.chapter
      ? Quiz.availableCount('chapter', { subjectId: s.subjectId, chapter: s.chapter })
      : countFor(mode);
    const reqCount = s.count === 'all' ? poolSize : Math.min(Number(s.count) || 0, poolSize);
    const currentSubject = bank.subjects.find(x => x.id === s.subjectId);
    const subjectName = (currentSubject || {}).name || '所选学科';
    const shortInRange = Quiz.buildPool(Object.assign({ subjectId: s.subjectId }, chapterFilter)).filter(x => x.q.type === 'short').length;

    const subjectChips = bank.subjects.map(sub => {
      const n = countFor(mode, sub.id);
      return '<button type="button" class="chip' + (s.subjectId === sub.id ? ' on' : '') + '" data-action="select-subject" data-id="' + esc(sub.id) + '"' + (n === 0 && s.subjectId !== sub.id ? ' disabled' : '') + '>' +
        '<span class="dot" style="background:' + sub.color + '"></span>' + esc(sub.name) + '<span class="n">' + n + '</span></button>';
    }).join('');

    const countChips = ['10', '20', '30', '50', 'all'].map(v => {
      const label = v === 'all' ? '全部' : v;
      return '<button type="button" class="chip' + (String(s.count) === v ? ' on' : '') + '" data-action="select-count" data-value="' + v + '">' + label + '</button>';
    }).join('');

    const kindToggle = '<div class="kind-toggle">' +
      '<button type="button" class="kind-card' + (!isExam ? ' on' : '') + '" data-action="select-kind" data-kind="practice">' +
      '<span class="kind-ic">' + icon('play') + '</span><span><strong>练习模式</strong><small>做完立刻看答案和解析</small></span></button>' +
      '<button type="button" class="kind-card' + (isExam ? ' on' : '') + '" data-action="select-kind" data-kind="exam">' +
      '<span class="kind-ic">' + icon('award') + '</span><span><strong>模拟考试</strong><small>可计时，交卷后统一判分</small></span></button>' +
      '</div>';

    let modeSection;
    if (isExam) {
      const timeChips = [['none', '不限时'], ['30', '30 分钟'], ['45', '45 分钟'], ['60', '60 分钟'], ['90', '90 分钟']].map(([v, label]) => {
        const on = v === 'none' ? s.minutes === '' : String(s.minutes) === v;
        return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-action="select-minutes" data-value="' + v + '">' + label + '</button>';
      }).join('');
      const customMin = s.minutes !== '' && !['30', '45', '60', '90'].includes(String(s.minutes)) ? s.minutes : '';
      const orderChips = [['random', '随机出题'], ['order', '顺序出题']].map(([v, label]) =>
        '<button type="button" class="chip' + (s.order === v ? ' on' : '') + '" data-action="select-order" data-value="' + v + '">' + label + '</button>'
      ).join('');
      modeSection = '<section class="setup-block"><h2 class="block-title">' + icon('award') + '考试设置</h2>' +
        '<p class="block-desc">模拟考试不显示答案，交卷后统一判分；错题会自动进入错题本。</p>' +
        '<div class="field"><span class="field-label">考试时间</span><div class="chips">' + timeChips +
        '<span class="custom-input"><input type="number" id="minutes-input" min="1" max="600" value="' + esc(customMin) + '" placeholder="自定义"><span>分钟</span></span></div></div>' +
        '<div class="field"><span class="field-label">出题顺序</span><div class="chips">' + orderChips + '</div></div>' +
        '</section>';
    } else {
      const modeCards = Quiz.PRACTICE_MODES.map(m => {
        const meta = Quiz.MODES[m];
        const n = countFor(m);
        const on = s.mode === m;
        const disabled = n === 0 && !on;
        return '<button type="button" class="mode-card' + (on ? ' on' : '') + '" data-action="select-mode" data-mode="' + m + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="mode-ic">' + icon(meta.icon) + '</span>' +
          '<span class="mode-body"><strong>' + esc(meta.label) + '</strong><small>' + esc(meta.desc) + '</small></span>' +
          '<span class="mode-count">' + n + ' 题</span></button>';
      }).join('');
      modeSection = '<section class="setup-block"><h2 class="block-title">' + icon('target') + '练习方式</h2>' + '<div class="mode-grid">' + modeCards + '</div></section>';
    }

    let chapterSection = '';
    if (chapterMode) {
      const chapters = Quiz.subjectChapters(s.subjectId);
      const chapterChips = chapters.map(ch => {
        const n = countFor('chapter', s.subjectId, { chapter: ch });
        const on = s.chapter === ch;
        return '<button type="button" class="chip chapter-chip' + (on ? ' on' : '') + '" data-action="select-chapter" data-chapter="' + esc(ch) + '"' + (n === 0 && !on ? ' disabled' : '') + '>' +
          esc(ch) + '<span class="n">' + n + '</span></button>';
      }).join('');
      chapterSection = '<section class="setup-block"><h2 class="block-title">' + icon('book') + '选择章节</h2>' +
        '<p class="block-desc">按章节顺序出题，一次专心练完一章。</p>' +
        '<div class="field"><div class="chips chapter-chips">' + (chapterChips || '<span class="muted-note">该学科暂无章节信息</span>') + '</div></div>' +
        '</section>';
    }

    let hint = '';
    if (poolSize === 0) {
      hint = isExam ? '当前范围没有可用于考试的题目（简答题不参与模拟考试）。' : '当前范围没有可用题目。';
    } else if (s.count !== 'all' && Number(s.count) > poolSize) {
      hint = '该范围共 ' + poolSize + ' 题，将全部抽取。';
    }
    if (isExam && shortInRange > 0) {
      hint += (hint ? ' ' : '') + '该范围有 ' + shortInRange + ' 道简答题，不参与模拟考试，可在练习模式中自评。';
    }

    const summary = (isExam
      ? ['模拟考试', subjectName, reqCount + ' 题', s.minutes ? s.minutes + ' 分钟' : '不限时', s.order === 'order' ? '顺序出题' : '随机出题']
      : [Quiz.MODES[s.mode].label, subjectName, chapterMode ? s.chapter : '', reqCount + ' 题', s.mode === 'order' ? '按章节顺序' : '']
    ).filter(Boolean);

    return '<div class="page setup">' +
      pageHead('组卷', '选择今天要练什么', '挑学科、挑模式、定题量。') +
      resumeCardHTML(s.subjectId, currentSubject) +
      '<section class="setup-block"><h2 class="block-title">' + icon('settings') + '模式</h2>' +
      kindToggle +
      '<div class="field"><span class="field-label">学科</span><div class="chips">' + subjectChips + '</div></div>' +
      '</section>' +
      modeSection + chapterSection +
      '<section class="setup-block"><h2 class="block-title">' + icon('layers') + '题量</h2>' +
      '<div class="field"><div class="chips">' + countChips +
      '<span class="custom-input"><input type="number" id="count-input" min="1" max="999" value="' + (s.count === 'all' ? '' : esc(s.count)) + '" placeholder="自定义"><span>题</span></span></div></div>' +
      '</section>' +
      '<div class="start-bar">' +
      '<div class="start-summary"><span class="start-title">' + esc(summary[0]) + '</span><span class="start-meta">' + summary.slice(1).map(esc).join(' · ') + '</span>' +
      (hint ? '<span class="start-hint">' + esc(hint) + '</span>' : '') + '</div>' +
      '<button class="btn primary lg" data-action="start-practice"' + (poolSize === 0 ? ' disabled' : '') + '>' + esc(Quiz.MODES[mode].start) + ' ' + icon('arrowRight') + '</button>' +
      '</div>' +
      '<p class="muted-note center">错题会累计错误次数；错题连续答对 2 次后自动归入「已掌握」，可在设置中关闭。</p>' +
      '</div>';
  };

  /* ============ 题库 ============ */

  Views.banks = function () {
    const bank = App.bank;
    const st = App.Store.state;

    const cards = bank.subjects.map(s => {
      let done = 0, seen = 0, correct = 0;
      s.questions.forEach(q => {
        const x = st.qstats[q.id];
        if (x && x.seen > 0) { done++; seen += x.seen; correct += x.correct || 0; }
      });
      const p = U.pct(done, s.questions.length);
      const acc = seen ? Math.round(correct / seen * 100) : null;
      const typeCount = {};
      s.questions.forEach(q => { typeCount[q.type] = (typeCount[q.type] || 0) + 1; });
      const types = Object.keys(typeCount).map(t => '<span class="type-pill">' + esc((Quiz.TYPES[t] || {}).short || t) + ' ' + typeCount[t] + '</span>').join('');
      return '<article class="bank-card" style="--sc:' + s.color + '">' +
        '<div class="bc-head"><span class="dot" style="background:' + s.color + '"></span><h3>' + esc(s.name) + '</h3>' +
        '<span class="sc-count">' + s.questions.length + ' 题</span></div>' +
        '<div class="bc-types">' + types + '</div>' +
        '<div class="bc-progress"><div class="sc-bar"><div style="width:' + p + '%;background:' + s.color + '"></div></div>' +
        '<span>已练 ' + done + '/' + s.questions.length + (acc == null ? '' : ' · 正确率 ' + acc + '%') + '</span></div>' +
        '<div class="bc-actions">' +
        '<button class="btn primary sm" data-action="subject-random" data-id="' + esc(s.id) + '">' + icon('shuffle') + '随机 20 题</button>' +
        '<button class="btn sm" data-action="subject-all" data-id="' + esc(s.id) + '">' + icon('layers') + '全部题目</button>' +
        '<button class="btn sm" data-action="subject-exam" data-id="' + esc(s.id) + '">' + icon('award') + '模拟考试</button>' +
        '</div></article>';
    }).join('');

    return '<div class="page banks">' +
      pageHead('题库', '题库一览', '按学科查看题量和练习进度；简答题可在「全部题目」里自评。') +
      (bank.meta.isDemo ? demoBanner() : '') +
      '<div class="bank-list">' + (cards || emptyBlock('book', '题库还是空的', '导入题库后这里会出现各学科。', '')) + '</div>' +
      '<div class="card tips-card"><h2 class="card-title">' + icon('lightbulb') + '题库更新</h2>' +
      '<p class="card-desc">题库由维护者统一更新：把新的 Word / txt 等资料整理后重新生成题库并发布，同学端刷新页面即可看到新题。已有的错题、收藏和统计会尽量保留。</p></div>' +
      '</div>';
  };

  /* ============ 错题本 ============ */

  Views.wrong = function () {
    const st = App.Store.state;
    const bank = App.bank;
    const tab = App.state.wrongTab || 'active';
    const counts = { active: 0, mastered: 0, favorite: 0 };
    bank.items.forEach(({ q }) => {
      const w = st.wrong[q.id];
      if (w && !w.masteredAt) counts.active++;
      if (w && w.masteredAt) counts.mastered++;
      if (st.favorites[q.id]) counts.favorite++;
    });

    const matchTab = item => {
      const id = item.q.id;
      if (tab === 'active') { const w = st.wrong[id]; return !!(w && !w.masteredAt); }
      if (tab === 'mastered') { const w = st.wrong[id]; return !!(w && w.masteredAt); }
      return !!st.favorites[id];
    };
    const allTab = bank.items.filter(matchTab);
    const perSub = {};
    allTab.forEach(x => { perSub[x.subject.id] = (perSub[x.subject.id] || 0) + 1; });
    const subjectsWith = bank.subjects.filter(s => perSub[s.id]);
    const validId = id => bank.subjects.some(s => s.id === id);
    let filterId = App.state.wrongSubject;
    if (!validId(filterId) || !perSub[filterId]) {
      const prefer = [App.Store.state.lastSubjectId, filterId].find(id => perSub[id]);
      filterId = prefer || (subjectsWith[0] && subjectsWith[0].id) || (validId(filterId) ? filterId : ((bank.subjects[0] && bank.subjects[0].id) || ''));
      App.state.wrongSubject = filterId;
    }
    const list = allTab.filter(x => x.subject.id === filterId);

    if (tab === 'active') {
      list.sort((a, b) => {
        const wa = st.wrong[a.q.id], wb = st.wrong[b.q.id];
        return ((wb.count || 0) - (wa.count || 0)) || ((wb.lastAt || 0) - (wa.lastAt || 0));
      });
    } else if (tab === 'mastered') {
      list.sort((a, b) => (st.wrong[b.q.id].masteredAt || 0) - (st.wrong[a.q.id].masteredAt || 0));
    } else {
      list.sort((a, b) => (st.favorites[b.q.id] || 0) - (st.favorites[a.q.id] || 0));
    }

    const subjectChips = subjectsWith.map(s => '<button type="button" class="chip' + (filterId === s.id ? ' on' : '') + '" data-action="wrong-subject" data-id="' + esc(s.id) + '">' +
      '<span class="dot" style="background:' + s.color + '"></span>' + esc(s.name) + '<span class="n">' + perSub[s.id] + '</span></button>').join('');

    let actionBar = '';
    if (tab === 'active' && list.length) {
      const highN = list.filter(x => ((st.wrong[x.q.id] || {}).count || 0) >= 2).length;
      actionBar = '<div class="list-actions">' +
        '<button class="btn primary" data-action="practice-wrong">' + icon('refresh') + '重练当前范围（' + list.length + '）</button>' +
        (highN ? '<button class="btn" data-action="practice-highfreq">' + icon('flag') + '只练高频（' + highN + '）</button>' : '') +
        '</div>';
    } else if (tab === 'favorite' && list.length) {
      actionBar = '<div class="list-actions"><button class="btn primary" data-action="practice-favorites">' + icon('star') + '练习当前收藏（' + list.length + '）</button></div>';
    }

    const meta = q => {
      const w = st.wrong[q.id];
      if (tab === 'mastered') return '已掌握 · ' + U.fmtRel(w.masteredAt);
      if (tab === 'favorite') return '收藏于 ' + U.fmtRel(st.favorites[q.id]);
      return '';
    };

    const listHTML = list.map(x => {
      const q = x.q, w = st.wrong[q.id];
      return '<article class="wrong-item" style="--sc:' + x.subject.color + '">' +
        '<div class="wi-head">' + typeBadge(q) + chapterBadge(q) +
        '<span class="wi-subj"><span class="dot" style="background:' + x.subject.color + '"></span>' + esc(x.subject.name) + '</span>' +
        (tab === 'active' && w ? '<span class="wi-wrong">' + icon('x') + '错 ' + (w.count || 0) + ' 次</span>' : '') +
        (meta(q) ? '<span class="wi-when">' + esc(meta(q)) + '</span>' : '') +
        '<span class="wi-right">' + starBtn(q) + '</span></div>' +
        '<div class="wi-stem">' + rich(q.stem) + '</div>' +
        '<details class="wi-detail"><summary>' + icon('eye') + '查看答案与解析</summary><div class="wi-detail-body">' +
        (q.options.length ? optionsHTML(q, null, { revealed: true }) : '') +
        '<div class="ans-line"><span class="ans-label">正确答案</span><span class="ans-val correct">' + rich(Quiz.answerText(q)) + '</span></div>' +
        explHTML(q) +
        '</div></details>' +
        '<div class="wi-actions">' +
        '<button class="btn sm" data-action="practice-one" data-id="' + esc(q.id) + '">' + icon('play') + '只练这题</button>' +
        (tab === 'active' ? '<button class="btn sm" data-action="master" data-id="' + esc(q.id) + '">' + icon('check') + '已掌握</button>' : '') +
        (tab === 'mastered' ? '<button class="btn sm" data-action="unmaster" data-id="' + esc(q.id) + '">' + icon('rotate') + '恢复待攻克</button>' : '') +
        (tab === 'favorite' ? '<button class="btn sm" data-action="toggle-fav" data-id="' + esc(q.id) + '">' + icon('star') + '取消收藏</button>' : '') +
        (st.wrong[q.id] ? '<button class="btn sm danger-ghost" data-action="remove-wrong" data-id="' + esc(q.id) + '">' + icon('trash') + '移出错题本</button>' : '') +
        '</div></article>';
    }).join('');

    let empty;
    if (tab === 'active') {
      empty = emptyBlock('alert', '还没有错题', '做错的题会自动记录在这里；不会的题也可以在练习中点「不会，看答案」。', '<a class="btn primary" href="#setup">去练几题</a>');
    } else if (tab === 'mastered') {
      empty = emptyBlock('check', '还没有已掌握的错题', '错题连续答对 2 次后会自动来到这里。', '');
    } else {
      empty = emptyBlock('star', '还没有收藏题目', '做题时点右上角的星标，就能把题收藏起来。', '');
    }

    return '<div class="page wrong">' +
      pageHead('错题本', '错题本与收藏', '答错的题自动收进来并按错误次数累计；连续答对 2 次自动归入「已掌握」。') +
      '<div class="tabs">' +
      '<button type="button" class="tab' + (tab === 'active' ? ' on' : '') + '" data-action="wrong-tab" data-tab="active">' + icon('alert') + '待攻克<span class="n">' + counts.active + '</span></button>' +
      '<button type="button" class="tab' + (tab === 'mastered' ? ' on' : '') + '" data-action="wrong-tab" data-tab="mastered">' + icon('check') + '已掌握<span class="n">' + counts.mastered + '</span></button>' +
      '<button type="button" class="tab' + (tab === 'favorite' ? ' on' : '') + '" data-action="wrong-tab" data-tab="favorite">' + icon('star') + '收藏<span class="n">' + counts.favorite + '</span></button>' +
      '</div>' +
      (allTab.length ? '<div class="chips filter-chips">' + subjectChips + '</div>' : '') +
      actionBar +
      (list.length ? '<div class="wrong-list">' + listHTML + '</div>' : empty) +
      '</div>';
  };

  /* ============ 设置 ============ */

  function toggleRow(key, title, desc) {
    const on = !!App.Store.state.settings[key];
    return '<div class="toggle-row"><div><strong>' + esc(title) + '</strong><small>' + esc(desc) + '</small></div>' +
      '<button type="button" class="switch' + (on ? ' on' : '') + '" data-action="toggle-setting" data-key="' + key + '" role="switch" aria-checked="' + on + '" aria-label="' + esc(title) + '"><span></span></button></div>';
  }

  Views.settings = function () {
    const bank = App.bank;
    let gen = bank.meta.generatedAt;
    if (gen) {
      const d = new Date(gen);
      gen = isNaN(d.getTime()) ? String(gen) : d.toLocaleString('zh-CN', { hour12: false });
    }
    const memoryWarn = App.Store.memoryOnly
      ? '<div class="notice warn"><span class="notice-ic">' + icon('alert') + '</span><div class="notice-body"><strong>浏览器没有开启本地存储</strong><span>本次进度可能无法保存。请关闭隐私模式或检查浏览器设置。</span></div></div>'
      : '';
    return '<div class="page settings">' +
      pageHead('设置', '设置与数据', '答题偏好、进度备份和题库信息。') +
      memoryWarn +
      '<section class="card"><h2 class="card-title">' + icon('book') + '题库信息</h2>' +
      '<div class="info-grid">' +
      '<div><span>题目总数</span><strong>' + bank.items.length + '</strong></div>' +
      '<div><span>学科数</span><strong>' + bank.subjects.length + '</strong></div>' +
      '<div><span>题库生成时间</span><strong class="small">' + esc(gen || '—') + '</strong></div>' +
      '</div>' +
      (bank.meta.isDemo ? '<p class="muted-note">当前是示例题库，仅用于体验功能。真实题库导入后会在题库信息里显示生成时间。</p>' : '') +
      '</section>' +
      '<section class="card"><h2 class="card-title">' + icon('settings') + '答题偏好</h2>' +
      toggleRow('shuffleOptions', '打乱选项顺序', '选择题每次作答时选项顺序随机，避免靠记位置答题。') +
      toggleRow('autoMaster', '错题自动掌握', '错题连续答对 2 次后自动归入「已掌握」。关闭后需要手动标记。') +
      '</section>' +
      '<section class="card"><h2 class="card-title">' + icon('download') + '数据备份</h2>' +
      '<p class="card-desc">答题记录和未完成的练习存档只保存在这台设备的浏览器里。换手机/电脑、清理浏览器缓存前，建议先导出备份。</p>' +
      '<div class="btn-row">' +
      '<button class="btn primary" data-action="export-data">' + icon('download') + '导出进度与错题</button>' +
      '<button class="btn" data-action="import-data">' + icon('upload') + '导入备份</button>' +
      '<button class="btn danger-ghost" data-action="clear-data">' + icon('trash') + '清空学习记录</button>' +
      '</div>' +
      '<p class="muted-note">备份文件为 JSON，包含错题本、收藏、答题统计、设置和未完成的练习存档。导入会覆盖当前进度。</p>' +
      '</section>' +
      '<section class="card"><h2 class="card-title">' + icon('lightbulb') + '使用说明</h2>' +
      '<ol class="howto">' +
      '<li><strong>组卷</strong>：一次只练一个学科；选学科和模式（随机 / 全部 / 按章节 / 智能 / 错题 / 高频 / 收藏），或直接开始模拟考试。</li>' +
      '<li><strong>按章节</strong>：选一个章节按顺序练；「全部题目」也会按章节顺序排列，并在题头显示当前章节和本章进度。</li>' +
      '<li><strong>练习</strong>：提交后立刻显示答案与解析；不会的题可以点「不会，看答案」，会记为错题。</li>' +
      '<li><strong>练习进度</strong>：日常练习会自动保存在本机浏览器，每个学科保留 1 份未完成的进度。中途退出或去看错题本不会丢；首页、组卷页可继续上次练习。已提交的题目恢复后不能重答，未提交的草稿会保留；模拟考试与期末模拟不存中途进度。</li>' +
      '<li><strong>错题本</strong>：错题自动收集并累计错误次数，可按错误次数排序重练。</li>' +
      '<li><strong>模拟考试</strong>：可选计时，作答时不显示答案，交卷后统一判分与回顾。</li>' +
      '<li><strong>期末模拟</strong>：按各科期末题型与题量抽一套完整模拟卷。马原按题型分值自动判客观题并展示主观题参考答案；人工智能不设分值，自动判单选、多选、判断、填空的对错，大题只展示参考答案；会计学结构已预留，题库导入后可开考。</li>' +
      '<li><strong>分享</strong>：把整个文件夹部署到 GitHub Pages 后把链接发给同学；各自进度互不影响。</li>' +
      '</ol>' +
      '</section>' +
      '<footer class="page-foot">期末刷题 · 本地优先，无需登录</footer>' +
      '</div>';
  };

  /* ============ 练习 / 考试 ============ */

  function elapsed(quiz) {
    return Math.max(0, Math.ceil((Date.now() - quiz.startedAt) / 1000));
  }

  function practiceNext(quiz, idx) {
    const n = quiz.items.length;
    if (idx < n - 1) return { type: 'goto', idx: idx + 1, label: '下一题' };
    const pendingIdx = quiz.states.findIndex(s => s.status !== 'done');
    if (pendingIdx >= 0) return { type: 'goto', idx: pendingIdx, label: '继续未答题' };
    return { type: 'finish', label: '查看结果' };
  }

  function dotsHTML(quiz) {
    return quiz.states.map((s, j) => {
      let cls = 'pdot';
      if (j === quiz.idx) cls += ' cur';
      if (s.status === 'done') cls += s.correct ? ' ok' : ' bad';
      else if (s.status === 'pending') cls += ' pend';
      return '<button type="button" class="' + cls + '" data-action="jump-question" data-i="' + j + '" aria-label="第 ' + (j + 1) + ' 题">' + (j + 1) + '</button>';
    }).join('');
  }

  function feedbackPractice(q, st) {
    if (st.status === 'idle') return '';
    if (st.status === 'pending') {
      const isFill = q.type === 'fill';
      return '<div class="feedback tip"><div class="fb-head">' + icon('eye') + '<strong>' + (isFill ? '与参考答案不一致，请对照判断' : '请对照参考答案自评') + '</strong></div>' +
        '<div class="fb-line"><span>你的答案</span><strong>' + rich(st.given || '（空）') + '</strong></div>' +
        '<div class="fb-line"><span>参考答案</span><strong class="ok">' + rich(Quiz.answerText(q)) + '</strong></div>' +
        explHTML(q) + '</div>';
    }
    const ok = !!st.correct;
    return '<div class="feedback ' + (ok ? 'ok' : 'bad') + '">' +
      '<div class="fb-head">' + (ok ? icon('check') : icon('x')) + '<strong>' + (ok ? '回答正确' : (st.skipped ? '未作答，已记为错题' : '回答错误')) + '</strong></div>' +
      (st.skipped ? '' : '<div class="fb-line"><span>你的答案</span><strong>' + rich(Quiz.givenText(q, st.given)) + '</strong></div>') +
      (ok ? '' : '<div class="fb-line"><span>正确答案</span><strong class="ok">' + rich(Quiz.answerText(q)) + '</strong></div>') +
      explHTML(q) + '</div>';
  }

  function actionPractice(quiz, st, nextInfo) {
    if (st.status === 'idle') {
      const canSubmit = Quiz.isAnswered(quiz.items[quiz.idx].q, st.draft);
      return '<div class="q-actions"><button class="btn ghost" data-action="reveal-answer">不会，看答案</button>' +
        '<button class="btn primary" data-action="submit-answer"' + (canSubmit ? '' : ' disabled') + '>提交答案</button></div>';
    }
    if (st.status === 'pending') {
      return '<div class="q-actions"><button class="btn danger-ghost" data-action="self-verdict" data-ok="0">我答错了</button>' +
        '<button class="btn primary" data-action="self-verdict" data-ok="1">我答对了</button></div>';
    }
    return '<div class="q-actions between">' +
      '<div>' + (quiz.idx > 0 ? '<button class="btn" data-action="prev-question">' + icon('arrowLeft') + '上一题</button>' : '') + '</div>' +
      '<button class="btn primary" data-action="next-question">' + nextInfo.label + ' ' + icon('arrowRight') + '</button></div>';
  }

  function chapterBand(quiz) {
    const show = quiz.mode === 'order' || quiz.mode === 'chapter' || (quiz.mode === 'exam' && quiz.order === 'order');
    if (!show) return '';
    const items = quiz.items;
    const i = quiz.idx;
    if (!items[i]) return '';
    const ch = items[i].q.chapter || '未分章节';
    let start = i, end = i + 1;
    while (start > 0 && (items[start - 1].q.chapter || '未分章节') === ch) start--;
    while (end < items.length && (items[end].q.chapter || '未分章节') === ch) end++;
    return '<div class="chapter-band">' + icon('book') +
      '<span class="chapter-band-name">' + esc(ch) + '</span>' +
      '<span class="chapter-band-meta">本章 ' + (i - start + 1) + ' / ' + (end - start) + ' 题</span>' +
      '</div>';
  }

  function practiceView() {
    const quiz = App.state.quiz;
    const i = quiz.idx;
    const item = quiz.items[i];
    const q = item.q;
    const st = quiz.states[i];
    const n = quiz.items.length;
    const revealed = st.status !== 'idle';
    const given = revealed ? st.given : st.draft;
    const doneStates = quiz.states.filter(s => s.status === 'done');
    const correctN = doneStates.filter(s => s.correct).length;
    const wrongN = doneStates.filter(s => !s.correct).length;
    const answered = doneStates.length;
    const nextInfo = practiceNext(quiz, i);

    return '<div class="quiz page">' +
      '<div class="quiz-top">' +
      '<button class="btn ghost sm" data-action="exit-quiz">' + icon('arrowLeft') + '退出</button>' +
      '<div class="quiz-title"><span class="q-kind">练习</span><strong>' + esc(quiz.title) + '</strong><span class="q-sub">· ' + esc(quiz.subjectName) + '</span></div>' +
      '<div class="quiz-status"><span class="qs ok">' + icon('check') + correctN + '</span><span class="qs bad">' + icon('x') + wrongN + '</span>' +
      '<span class="timer" id="quiz-timer">用时 ' + U.fmtClock(elapsed(quiz)) + '</span></div>' +
      '</div>' +
      '<div class="progress"><div style="width:' + U.pct(answered, n) + '%"></div></div>' +
      '<div class="quiz-progress-text">已完成 ' + answered + ' / ' + n + ' 题</div>' +
      chapterBand(quiz) +
      '<article class="q-card">' +
      '<div class="q-meta"><span class="q-no">第 ' + (i + 1) + ' 题</span>' + typeBadge(q) + chapterBadge(q) +
      '<span class="q-subject"><span class="dot" style="background:' + item.subject.color + '"></span>' + esc(item.subject.name) + '</span>' +
      '<span class="q-meta-right">' + starBtn(q) + '</span></div>' +
      '<div class="q-stem">' + rich(q.stem) + '</div>' +
      answerAreaHTML(q, st, given, revealed) +
      feedbackPractice(q, st) +
      actionPractice(quiz, st, nextInfo) +
      '</article>' +
      '<div class="q-nav"><div class="dots">' + dotsHTML(quiz) + '</div>' +
      '<div class="quiz-hint">快捷键：A/B/C/D 或 1/2/3/4 选择，Enter 提交 / 下一题 · 退出自动保存进度</div></div>' +
      '</div>';
  }

  function examView() {
    const quiz = App.state.quiz;
    const i = quiz.idx;
    const item = quiz.items[i];
    const q = item.q;
    const st = quiz.states[i];
    const n = quiz.items.length;
    let answered = 0;
    quiz.states.forEach((s, j) => { if (Quiz.isAnswered(quiz.items[j].q, s.draft)) answered++; });
    const remain = quiz.deadline ? Math.max(0, Math.floor((quiz.deadline - Date.now()) / 1000)) : 0;
    const timerText = quiz.deadline ? '剩余 ' + U.fmtClock(remain) : '用时 ' + U.fmtClock(elapsed(quiz));
    const sheet = quiz.states.map((s, j) => {
      const ans = Quiz.isAnswered(quiz.items[j].q, s.draft);
      let cls = 'snum';
      if (j === i) cls += ' cur';
      if (ans) cls += ' done';
      return '<button type="button" class="' + cls + '" data-action="jump-question" data-i="' + j + '">' + (j + 1) + '</button>';
    }).join('');

    return '<div class="quiz page exam">' +
      '<div class="quiz-top">' +
      '<button class="btn ghost sm" data-action="exit-quiz">' + icon('arrowLeft') + '退出</button>' +
      '<div class="quiz-title"><span class="q-kind exam">模拟考试</span><strong>' + esc(quiz.title) + '</strong><span class="q-sub">· ' + esc(quiz.subjectName) + '</span></div>' +
      '<div class="quiz-status"><span class="qs">已答 ' + answered + '/' + n + '</span>' +
      '<span class="timer" id="quiz-timer">' + timerText + '</span>' +
      '<button class="btn primary sm" data-action="submit-exam">交卷</button></div>' +
      '</div>' +
      '<div class="progress"><div style="width:' + U.pct(answered, n) + '%"></div></div>' +
      chapterBand(quiz) +
      '<div class="exam-layout">' +
      '<aside class="exam-sheet"><div class="sheet-title">答题卡</div><div class="sheet-grid">' + sheet + '</div>' +
      '<div class="sheet-legend"><span><i class="legend-dot done"></i>已答</span><span><i class="legend-dot"></i>未答</span><span><i class="legend-dot cur"></i>当前</span></div>' +
      '<button class="btn primary block" data-action="submit-exam">交卷并查看成绩</button>' +
      '<p class="sheet-note">' + (quiz.minutes ? '限时 ' + quiz.minutes + ' 分钟。' : '不限时。') + '交卷后统一判分，错题自动进入错题本。</p></aside>' +
      '<article class="q-card">' +
      '<div class="q-meta"><span class="q-no">第 ' + (i + 1) + ' / ' + n + ' 题</span>' + typeBadge(q) + chapterBadge(q) +
      '<span class="q-subject"><span class="dot" style="background:' + item.subject.color + '"></span>' + esc(item.subject.name) + '</span>' +
      '<span class="q-meta-right">' + starBtn(q) + '</span></div>' +
      '<div class="q-stem">' + rich(q.stem) + '</div>' +
      answerAreaHTML(q, st, st.draft, false) +
      '<div class="q-actions between"><div>' + (i > 0 ? '<button class="btn" data-action="prev-question">' + icon('arrowLeft') + '上一题</button>' : '') + '</div>' +
      '<div>' + (i < n - 1 ? '<button class="btn" data-action="next-question">下一题 ' + icon('arrowRight') + '</button>' : '<button class="btn primary" data-action="submit-exam">交卷</button>') + '</div></div>' +
      '</article>' +
      '</div>' +
      '<div class="quiz-hint">考试中不显示答案。快捷键：A/B/C/D 或 1/2/3/4 选择，←/→ 切题。</div>' +
      '</div>';
  }

  /* ============ 期末模拟 ============ */

  function mockBlueprintRows(bp) {
    const scored = bp.scored !== false;
    return bp.sections.map(sec => '<div class="mock-row">' +
      '<span class="mock-row-name">' + esc(sec.label) + '</span>' +
      '<span class="mock-row-formula">' + esc(scored ? (sec.per != null ? sec.count + ' 题 × ' + sec.per + ' 分' : sec.count + ' 题') : sec.count + ' 题') + '</span>' +
      '<span class="mock-row-score' + (scored ? '' : ' unscored') + '">' + esc(scored ? sec.score + ' 分' : '不计分') + '</span></div>').join('');
  }

  Views.mock = function () {
    const cards = Mock.blueprints.map(bp => {
      const st = Mock.status(bp.id);
      const ready = st.ready;
      const color = st.subject ? st.subject.color : '#8a9a94';
      const notes = bp.notes.map(n => '<li>' + esc(n) + '</li>').join('');
      const action = ready
        ? '<button type="button" class="btn primary block" data-action="start-mock" data-id="' + esc(bp.id) + '">' + icon('play') + '抽取一套模拟卷 ' + icon('arrowRight') + '</button>'
        : '<button type="button" class="btn block" disabled>' + icon('clock') + '题库补充后开考</button>';
      return '<article class="mock-card' + (ready ? '' : ' pending') + '" style="--sc:' + esc(color) + '">' +
        '<div class="mock-card-head"><span class="mock-ic">' + icon('award') + '</span>' +
        '<div class="mock-card-title"><h2>' + esc(bp.shortName) + ' · 期末模拟</h2>' +
        '<p>' + esc(bp.name) + ' · ' + (bp.scored !== false ? '满分 ' + bp.totalScore + ' 分' : '不设分值') + ' · 共 ' + Mock.countOf(bp) + ' 题</p></div>' +
        '<span class="mock-pill' + (ready ? ' ok' : '') + '">' + esc(bp.tag || (ready ? '可开考' : '题库待补充')) + '</span></div>' +
        '<div class="mock-blueprint">' + mockBlueprintRows(bp) + '</div>' +
        '<ul class="mock-notes">' + notes + '</ul>' +
        (ready ? '' : '<p class="mock-pending">' + esc(st.error || bp.pendingNote || '') + '</p>') +
        '<div class="mock-card-foot">' + action + '</div>' +
        '</article>';
    }).join('');
    return '<div class="page mock-home">' +
      pageHead('期末模拟', '按期末题型，完整模考一次', '按各科期末考试的题型、题量（及分值）组一套模拟卷；交卷后自动判客观题，主观题对照参考答案复习。') +
      '<div class="mock-guide">' +
      '<div>' + icon('layers') + '<span><strong>按纲组卷</strong><small>题型、题量对照期末，有分值则计分</small></span></div>' +
      '<div>' + icon('eye') + '<span><strong>交卷前不显示答案</strong><small>像考试一样一次做完再对答案</small></span></div>' +
      '<div>' + icon('book') + '<span><strong>主观题给参考答案</strong><small>不自动估分，重点对照要点复习</small></span></div>' +
      '</div>' +
      '<div class="mock-grid">' + cards + '</div>' +
      '<p class="muted-note center">期末模拟是独立板块，原有的组卷和模拟考试仍然保留。</p>' +
      '<footer class="page-foot">期末模拟 · 自动判客观题 · 主观题对照参考答案 · 客观错题自动进入错题本</footer>' +
      '</div>';
  };

  function mockExamView() {
    const quiz = App.state.quiz;
    const i = quiz.idx;
    const item = quiz.items[i];
    const q = item.q;
    const st = quiz.states[i];
    const n = quiz.items.length;
    const scored = quiz.scored !== false;
    const objectiveTotal = quiz.items.filter(x => !x.subjective).length;
    const subjectiveTotal = n - objectiveTotal;
    let answered = 0;
    quiz.states.forEach((s, j) => { if (Quiz.isAnswered(quiz.items[j].q, s.draft)) answered++; });

    const sheet = quiz.sections.map(sec => {
      let btns = '';
      for (let j = sec.start; j < sec.end; j++) {
        const s = quiz.states[j];
        const ans = Quiz.isAnswered(quiz.items[j].q, s.draft);
        let cls = 'snum';
        if (j === i) cls += ' cur';
        if (ans) cls += ' done';
        btns += '<button type="button" class="' + cls + '" data-action="jump-question" data-i="' + j + '" aria-label="第 ' + (j + 1) + ' 题">' + (j + 1) + '</button>';
      }
      return '<div class="mock-sheet-sec"><div class="mock-sheet-head"><span>' + esc(sec.label) + '</span><em>' + (sec.start + 1) + '–' + sec.end + ' 题' + (scored ? ' · ' + sec.score + ' 分' : '') + '</em></div>' +
        '<div class="sheet-grid">' + btns + '</div></div>';
    }).join('');

    const sec = quiz.sections[item.sectionIndex];
    const answerNote = item.subjective
      ? (scored ? '主观题 · 不计自动分' : '主观题 · 对照参考答案')
      : (scored ? '本题 ' + item.per + ' 分' : '客观题 · 自动判对错');
    return '<div class="quiz page exam mock-exam">' +
      '<div class="quiz-top">' +
      '<button class="btn ghost sm" data-action="exit-quiz">' + icon('arrowLeft') + '退出</button>' +
      '<div class="quiz-title"><span class="q-kind mock">期末模拟</span><strong>' + esc(quiz.title) + '</strong><span class="q-sub">· ' + (scored ? '满分 ' + quiz.totalScore + ' 分' : '不设分值') + '</span></div>' +
      '<div class="quiz-status"><span class="qs">已答 ' + answered + '/' + n + '</span>' +
      '<span class="timer" id="quiz-timer">用时 ' + U.fmtClock(elapsed(quiz)) + '</span>' +
      '<button class="btn primary sm" data-action="submit-mock">交卷</button></div>' +
      '</div>' +
      '<div class="progress"><div style="width:' + U.pct(answered, n) + '%"></div></div>' +
      '<div class="quiz-progress-text">已答 <span id="mock-answered">' + answered + '</span> / ' + n + ' 题 · 交卷前不显示答案</div>' +
      '<div class="exam-layout mock-layout">' +
      '<aside class="exam-sheet mock-sheet"><div class="sheet-title">答题卡</div>' + sheet +
      '<div class="sheet-legend"><span><i class="legend-dot done"></i>已答</span><span><i class="legend-dot"></i>未答</span><span><i class="legend-dot cur"></i>当前</span></div>' +
      '<button class="btn primary block" data-action="submit-mock">交卷并查看成绩</button>' +
      '<p class="sheet-note">' + (scored
        ? '客观题满分 ' + quiz.objectiveFull + ' 分自动判分；主观题满分 ' + quiz.subjectiveFull + ' 分对照参考答案。'
        : '客观题 ' + objectiveTotal + ' 题自动判对错；主观题 ' + subjectiveTotal + ' 题对照参考答案，不计分。') + '</p></aside>' +
      '<article class="q-card">' +
      '<div class="q-meta"><span class="q-no">第 ' + (i + 1) + ' / ' + n + ' 题</span>' + typeBadge(q) +
      '<span class="badge score' + (item.subjective ? ' subj' : '') + '">' + esc(answerNote) + '</span>' +
      '<span class="q-subject"><span class="dot" style="background:' + item.subject.color + '"></span>' + esc(item.subject.name) + '</span>' +
      '<span class="q-meta-right">' + starBtn(q) + '</span></div>' +
      '<div class="mock-sec-tag">' + icon('layers') + '<span>' + esc(item.sectionLabel) + '</span><em>共 ' + sec.count + ' 题' + (scored ? ' · ' + sec.score + ' 分' : '') + '</em></div>' +
      '<div class="q-stem">' + rich(q.stem) + '</div>' +
      answerAreaHTML(q, st, st.draft, false, item.subjective ? '写下你的答案，交卷后对照参考答案…' : '输入答案…') +
      '<div class="q-actions between"><div>' + (i > 0 ? '<button class="btn" data-action="prev-question">' + icon('arrowLeft') + '上一题</button>' : '') + '</div>' +
      '<div>' + (i < n - 1 ? '<button class="btn" data-action="next-question">下一题 ' + icon('arrowRight') + '</button>' : '<button class="btn primary" data-action="submit-mock">交卷并查看成绩</button>') + '</div></div>' +
      '</article>' +
      '</div>' +
      '<div class="quiz-hint">交卷前不显示答案。快捷键：A/B/C/D 选择，←/→ 切题；' + (scored ? '简答题和材料分析题' : '填空题和大题') + '请直接输入。</div>' +
      '</div>';
  }

  function mockSubjectiveReview(x, unscored) {
    const q = x.q;
    return '<article class="review-item mock-subj">' +
      '<div class="ri-head"><span class="ri-no">' + x.no + '.</span>' + typeBadge(q) + chapterBadge(q) +
      '<span class="ri-result mock-subj-tag">' + (unscored ? '主观题 · 不计分' : '主观题 · 不计自动分') + '</span></div>' +
      '<div class="ri-stem">' + rich(q.stem) + '</div>' +
      '<div class="ans-summary">' +
      '<div class="ans-line"><span class="ans-label">你的答案</span><span class="ans-val">' + (x.skipped ? '未作答' : rich(Quiz.givenText(q, x.given))) + '</span></div>' +
      '<div class="ans-line"><span class="ans-label">参考答案</span><span class="ans-val correct">' + rich(Quiz.answerText(q)) + '</span></div>' +
      '</div>' +
      (q.explanation ? explHTML(q) : '') +
      '</article>';
  }

  function mockResultView(r) {
    const scored = r.scored !== false;
    const gauge = scored ? r.scoreRate : r.accuracy;
    const msg = scored
      ? (r.scoreRate >= 90 ? '客观题很稳，主观题再把要点写完整。' : r.scoreRate >= 75 ? '客观题不错，主观题把参考答案的要点过一遍。' : r.scoreRate >= 60 ? '客观题基础还在，先把失分题对照解析弄懂。' : '别急，先把这套卷的客观错题和主观题参考答案吃透。')
      : (r.accuracy >= 90 ? '客观题很稳，大题再对照参考答案把要点补齐。' : r.accuracy >= 75 ? '客观题不错，把错题和大题参考答案的要点过一遍。' : r.accuracy >= 60 ? '客观题基础还在，先把答错的题对照解析弄懂。' : '别急，先把这套卷的客观错题和大题参考答案吃透。');
    const color = gauge >= 75 ? 'var(--primary)' : gauge >= 60 ? 'var(--amber)' : 'var(--danger)';
    const scoreRows = r.sections.map(sec => {
      if (!scored) {
        const state = sec.subjective ? '主观题 · 不计分' : '答对 ' + sec.correct + ' / ' + sec.count + ' 题';
        const formula = sec.count + ' 题' + (sec.subjective ? ' · 对照参考答案' : ' · 答对 ' + sec.correct + ' / ' + sec.count + ' 题');
        return '<div class="mock-score-row"><div class="ms-name"><strong>' + esc(sec.label) + '</strong><small>' + esc(formula) + '</small></div>' +
          '<div class="ms-pts' + (sec.subjective ? ' subj' : ' unscored') + '">' + esc(state) + '</div></div>';
      }
      const formula = (sec.per != null ? sec.count + ' 题 × ' + sec.per + ' 分' : sec.count + ' 题') + ' · 共 ' + sec.score + ' 分';
      const state = sec.subjective ? '主观题 · 不计自动分' : '得 ' + sec.got + ' / ' + sec.score + ' 分';
      return '<div class="mock-score-row"><div class="ms-name"><strong>' + esc(sec.label) + '</strong><small>' + esc(formula) + (sec.subjective ? '' : ' · 答对 ' + sec.correct + ' / ' + sec.count + ' 题') + '</small></div>' +
        '<div class="ms-pts' + (sec.subjective ? ' subj' : '') + '">' + esc(state) + '</div></div>';
    }).join('');
    const reviews = r.sections.map(sec => {
      const seg = r.items.slice(sec.start, sec.end);
      const list = seg.map(x => sec.subjective ? mockSubjectiveReview(x, !scored) : reviewItem(x.q, x.subject, x.given, x.correct, x.skipped, x.no)).join('');
      const head = sec.subjective ? '主观题 · 参考答案' : (scored ? '得 ' + sec.got + ' / ' + sec.score + ' 分' : '答对 ' + sec.correct + ' / ' + sec.count + ' 题');
      return '<section class="section mock-review-sec"><div class="section-head"><h2>' + esc(sec.label) + ' <span class="n">' + sec.count + ' 题</span></h2><span class="mock-subnote">' + esc(head) + '</span></div>' +
        '<div class="review-list">' + list + '</div></section>';
    }).join('');
    const chips = scored
      ? '<span class="rchip">' + esc(r.quiz.title) + '</span><span class="rchip">满分 ' + r.quiz.totalScore + ' 分</span><span class="rchip">用时 ' + U.fmtDuration(r.durationSec) + '</span>'
      : '<span class="rchip">' + esc(r.quiz.title) + '</span><span class="rchip">共 ' + r.total + ' 题 · 不设分值</span><span class="rchip">用时 ' + U.fmtDuration(r.durationSec) + '</span>';
    const side = scored
      ? ring(r.scoreRate, '<strong>' + r.scoreRate + '%</strong><span>客观题得分率</span>', color) +
        '<div class="result-nums"><div><strong>' + r.objectiveScore + '</strong><span>客观题得分 / ' + r.objectiveFull + '</span></div>' +
        '<div><strong class="ok">' + r.objectiveCorrect + '</strong><span>客观题答对</span></div>' +
        '<div><strong class="bad">' + r.objectiveWrong + '</strong><span>客观题失分题</span></div></div>'
      : ring(r.accuracy, '<strong>' + r.accuracy + '%</strong><span>客观题正确率</span>', color) +
        '<div class="result-nums"><div><strong class="ok">' + r.objectiveCorrect + '</strong><span>客观题答对</span></div>' +
        '<div><strong class="bad">' + r.objectiveWrong + '</strong><span>客观题答错</span></div>' +
        '<div><strong>' + r.subjectiveTotal + '</strong><span>主观题不计分</span></div></div>';
    const objNames = r.sections.filter(s => !s.subjective).map(s => s.short).join('、');
    const subjNames = r.sections.filter(s => s.subjective).map(s => s.short).join('、');
    const note = scored
      ? '本卷只自动判单选、多选、判断三种客观题，满分 ' + r.objectiveFull + ' 分；简答题和材料分析题共 ' + r.subjectiveFull + ' 分不计入自动得分，请对照参考答案复习。客观错题已自动记入错题本。'
      : '本卷不设分值。' + objNames + '共 ' + r.objectiveTotal + ' 道客观题由系统自动判对错：多选全部选对才算对，填空按题库标准答案判定；答错的客观题已自动记入错题本。主观题（' + subjNames + '）共 ' + r.subjectiveTotal + ' 题，只对照参考答案、不计分、不记入错题。';

    return '<div class="page result mock-result">' +
      '<header class="result-hero mock-hero"><div class="result-main">' +
      '<p class="eyebrow">' + (scored ? '期末模拟 · 成绩单' : '期末模拟 · 答卷回顾') + '</p>' +
      '<h1>' + msg + '</h1>' +
      '<div class="result-chips">' + chips + '</div>' +
      '<div class="result-actions">' +
      '<button class="btn primary" data-action="again-quiz">' + icon('refresh') + '再抽一套新卷</button>' +
      '<button class="btn" data-action="go-mock">' + icon('layers') + '返回期末模拟</button>' +
      '<button class="btn ghost" data-action="go-home">' + icon('home') + '返回首页</button>' +
      '</div></div>' +
      '<div class="result-side">' + side + '</div>' +
      '</header>' +
      '<div class="mock-note">' + icon('alert') + '<span>' + note + '</span></div>' +
      '<section class="section"><div class="section-head"><h2>' + (scored ? '得分明细' : '答题明细') + '</h2><span class="mock-subnote">' + (scored ? '自动判分 ' + r.objectiveFull + ' 分 + 主观题 ' + r.subjectiveFull + ' 分' : '客观题自动判对错 · 本卷不设分值') + '</span></div>' +
      '<div class="mock-scorecard">' + scoreRows + '</div></section>' +
      reviews +
      '<footer class="page-foot">' + (scored ? '期末模拟 · 只自动判客观题 · 主观题对照参考答案' : '期末模拟 · 客观题自动判对错 · 主观题对照参考答案 · 本卷不设分值') + '</footer>' +
      '</div>';
  }

  Views.quiz = function () {
    const quiz = App.state.quiz;
    if (!quiz) return Views.home();
    if (quiz.kind === 'mock') return mockExamView();
    return quiz.kind === 'exam' ? examView() : practiceView();
  };

  /* ============ 结果 ============ */

  Views.result = function () {
    const r = App.state.result;
    if (!r) return Views.home();
    if (r.kind === 'mock') return mockResultView(r);
    const quiz = r.quiz;
    const isExam = r.kind === 'exam';
    const wrongItems = r.items.filter(x => !x.correct);
    const rightItems = r.items.filter(x => x.correct);
    const acc = r.accuracy;
    const msg = acc >= 90 ? '非常稳，继续保持。' : acc >= 75 ? '不错，把错题再过一遍就更稳了。' : acc >= 60 ? '基础还在，错题重点看解析。' : '别急，先把这次的错题吃透。';
    const color = acc >= 75 ? 'var(--primary)' : acc >= 60 ? 'var(--amber)' : 'var(--danger)';

    const wrongHTML = wrongItems.length
      ? '<div class="review-list">' + wrongItems.map(x => reviewItem(x.q, x.subject, x.given, false, x.skipped, x.no)).join('') + '</div>'
      : emptyBlock('check', '全部答对', '这一组没有错题，换一组或去错题本看看。', '');
    const rightHTML = rightItems.length
      ? '<section class="section"><div class="section-head"><h2>答对的题 <span class="n">' + rightItems.length + '</span></h2></div>' +
        '<div class="review-list">' + rightItems.map(x => {
          const plainStem = x.q.stem.replace(/\s+/g, ' ').trim();
          const shortStem = plainStem.length > 70 ? plainStem.slice(0, 70) + '…' : plainStem;
          return '<details class="review-fold"><summary><span class="rf-no">' + x.no + '.</span>' + typeBadge(x.q) +
            '<span class="rf-stem">' + esc(shortStem) + '</span><span class="rf-mark ok">' + icon('check') + '</span></summary>' +
            '<div class="rf-body">' + reviewItem(x.q, x.subject, x.given, true, false, null) + '</div></details>';
        }).join('') + '</div></section>'
      : '';

    return '<div class="page result">' +
      '<header class="result-hero"><div class="result-main">' +
      '<p class="eyebrow">' + (isExam ? '模拟考试 · 成绩单' : '练习 · 本次结果') + '</p>' +
      '<h1>' + msg + '</h1>' +
      '<div class="result-chips"><span class="rchip">' + esc(quiz.title) + '</span><span class="rchip">' + esc(quiz.subjectName) + '</span>' +
      '<span class="rchip">' + U.fmtDuration(r.durationSec) + '</span>' +
      (isExam && quiz.minutes ? '<span class="rchip">限时 ' + quiz.minutes + ' 分钟</span>' : '') + '</div>' +
      '<div class="result-actions">' +
      (wrongItems.length ? '<button class="btn primary" data-action="retry-wrong">' + icon('refresh') + '重练本次错题（' + wrongItems.length + '）</button>' : '') +
      '<button class="btn" data-action="again-quiz">' + icon('rotate') + '再来一组</button>' +
      '<button class="btn ghost" data-action="go-home">' + icon('home') + '返回首页</button>' +
      '</div></div>' +
      '<div class="result-side">' + ring(acc, '<strong>' + acc + '%</strong><span>正确率</span>', color) +
      '<div class="result-nums"><div><strong>' + r.total + '</strong><span>总题数</span></div>' +
      '<div><strong class="ok">' + r.correct + '</strong><span>答对</span></div>' +
      '<div><strong class="bad">' + r.wrong + '</strong><span>答错 / 未答</span></div></div></div>' +
      '</header>' +
      '<section class="section"><div class="section-head"><h2>错题回顾 <span class="n">' + wrongItems.length + '</span></h2>' +
      (wrongItems.length ? '<button class="link-btn" data-action="retry-wrong">只重练这些题 ' + icon('chevronRight') + '</button>' : '') +
      '</div>' + wrongHTML + '</section>' +
      rightHTML +
      '<footer class="page-foot">错题已自动记入错题本 · 连续答对 2 次自动归入已掌握</footer>' +
      '</div>';
  };

  Views.render = function (page) {
    switch (page) {
      case 'mock': return Views.mock();
      case 'setup': return Views.setup();
      case 'banks': return Views.banks();
      case 'wrong': return Views.wrong();
      case 'settings': return Views.settings();
      case 'quiz': return Views.quiz();
      case 'result': return Views.result();
      default: return Views.home();
    }
  };

  App.Views = Views;
})();
