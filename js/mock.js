/* 期末模拟：按各科期末题型蓝图组卷与判分 */
(function () {
  const App = window.App;
  const U = App.util;
  const Quiz = App.Quiz;

  // 马原期末的“材料分析题”从现有论述题中抽取。源文件里论述题没有独立题型字段，
  // 因此用精确题干列出这 13 道论述题，其余 short 题视为简答题。
  const MA_YUAN_MATERIAL_STEMS = [
    '结合自身实际谈谈大学生应该如何学习和运用马克思主义？',
    '马克思主义的当代价值有哪些？',
    '结合辩证否定观谈谈如何对待传统文化和外来文化。',
    '结合实际谈一谈量变与质变的辩证关系原理对你的启发。',
    '如何处理好主观能动性和客观规律性的关系。',
    '论述矛盾的普遍性和特殊性原理及其现实意义',
    '论述认识的总规律及其现实意义。',
    '用真理的绝对性与相对性辩证统一的原理，说明对待马克思主义应持的正确态度。',
    '结合实际谈谈为什么说实践的观点是辩证唯物主义认识论第一的和基本的观点。',
    '结合实际谈谈你对真理和价值辩证关系的认识。',
    '用认识论的相关原理谈谈你对创新的理解。',
    '价值规律的内容、表现形式和作用是什么?如何运用价值规律促进我国生产力的发展?',
    '为什么说剩余价值规律是资本主义的基本经济规律?'
  ];

  const BLUEPRINTS = [
    {
      id: 'mayuan',
      shortName: '马原',
      name: '马克思主义基本原理',
      title: '马原期末模拟卷',
      tag: '已有题库 · 可开考',
      ready: true,
      subjectId: 's_c46279fd',
      subjectPrefix: '马克思主义基本原理',
      scored: true,
      totalScore: 100,
      sections: [
        { key: 'single', label: '一、单项选择题', short: '单选', type: 'single', count: 20, per: 1, score: 20, subjective: false, rule: '每题 1 分，共 20 分' },
        { key: 'multi', label: '二、多项选择题', short: '多选', type: 'multi', count: 10, per: 2, score: 20, subjective: false, rule: '每题 2 分，共 20 分（全部选对得分）' },
        { key: 'judge', label: '三、判断题', short: '判断', type: 'judge', count: 20, per: 1, score: 20, subjective: false, rule: '每题 1 分，共 20 分' },
        { key: 'short', label: '四、简答题', short: '简答', type: 'short', count: 4, per: 5, score: 20, subjective: true, rule: '每题 5 分，共 20 分' },
        { key: 'material', label: '五、材料分析题', short: '材料分析', type: 'short', count: 2, per: 10, score: 20, subjective: true, rule: '每题 10 分，共 20 分；从现有论述题中随机抽 2 道' }
      ],
      notes: [
        '客观题 60 分：单选、多选、判断由系统自动判分；多选题全部选对才得分。',
        '主观题 40 分：简答题 4 题 + 材料分析题 2 题，只展示参考答案，不计入自动得分。',
        '每套卷按题型随机抽题；材料分析题从马原 13 道论述题中随机抽 2 道。'
      ]
    },
    {
      id: 'ai',
      shortName: '人工智能',
      name: '人工智能',
      title: '人工智能期末模拟卷',
      tag: '已有题库 · 可开考',
      ready: true,
      subjectId: 'ai',
      subjectPrefix: '人工智能',
      scored: false,
      totalScore: null,
      sections: [
        { key: 'single', label: '一、单项选择题', short: '单选', type: 'single', count: 16, per: null, score: null, subjective: false, rule: '16 题' },
        { key: 'multi', label: '二、多项选择题', short: '多选', type: 'multi', count: 10, per: null, score: null, subjective: false, rule: '10 题（暂定）' },
        { key: 'judge', label: '三、判断题', short: '判断', type: 'judge', count: 14, per: null, score: null, subjective: false, rule: '14 题' },
        { key: 'fill', label: '四、填空题', short: '填空', type: 'fill', count: 5, per: null, score: null, subjective: false, rule: '5 题' },
        { key: 'big', label: '五、大题', short: '大题', type: 'short', count: 1, per: null, score: null, subjective: true, rule: '1 题（5-1 论述题）' }
      ],
      notes: [
        '单选 16、判断 14、填空 5、大题 1 按你提供的题量；多选暂定 10 道。',
        '全卷 46 题，只按题量组卷，不设分值，也不计时。',
        '客观题 45 题（单选、多选、判断、填空）由系统自动判对错：多选全部选对才算对，填空按题库标准答案判定；答错的客观题自动进入错题本。',
        '大题固定使用题库里现有的 5-1 论述题（AI 与数学研究）；交卷后展示参考答案，不计分。'
      ]
    },
    {
      id: 'accounting',
      shortName: '会计',
      name: '会计学',
      title: '会计学期末模拟卷（结构预留）',
      tag: '题库待补充',
      ready: false,
      subjectPrefix: '会计',
      scored: true,
      totalScore: 100,
      pendingNote: '会计题库还没导入。已按你给的期末题型预留组卷结构，题库到位后即可开考。',
      sections: [
        { key: 'single', label: '一、单项选择题', short: '单选', type: 'single', count: 15, per: 2, score: 30, subjective: false, rule: '15 题 × 2 分 = 30 分' },
        { key: 'multi', label: '二、多项选择题', short: '多选', type: 'multi', count: 5, per: 2, score: 10, subjective: false, rule: '5 题 × 2 分 = 10 分' },
        { key: 'analysis', label: '三、辨析题', short: '辨析', type: 'short', count: 5, per: 2, score: 10, subjective: true, rule: '5 题 × 2 分 = 10 分' },
        { key: 'short', label: '四、简答题', short: '简答', type: 'short', count: 3, per: null, score: 10, subjective: true, rule: '3 题，共 10 分' },
        { key: 'calc', label: '五、计算题', short: '计算', type: 'short', count: 1, per: 10, score: 10, subjective: true, rule: '1 题 × 10 分 = 10 分' },
        { key: 'entry', label: '六、分录 / 分布题', short: '分录', type: 'short', count: 15, per: 2, score: 30, subjective: true, rule: '15 题 × 2 分 = 30 分' }
      ],
      notes: [
        '题型分值完全按你给的会计期末结构预留：单选 30 + 多选 10 + 辨析 10 + 简答 10 + 计算 10 + 分录/分布 30 = 100 分。',
        '复习重点：第 1、2、3、6、7 章刷小题；第 4 章重点刷分录 / 分布题与计算题；第 5、8 章不考，第 9 章学有余力再看。',
        '题库到位前不会生成试卷；导入后会按第 1、2、3、6、7 章小题 + 第 4 章大题接入。'
      ]
    }
  ];

  function countOf(bp) {
    return bp.sections.reduce((n, s) => n + s.count, 0);
  }

  function findSubject(bp) {
    if (bp.subjectId) {
      const byId = App.bank.subjects.find(s => s.id === bp.subjectId);
      if (byId) return byId;
    }
    if (bp.subjectPrefix) {
      return App.bank.subjects.find(s => s.name.indexOf(bp.subjectPrefix) === 0) || null;
    }
    return null;
  }

  function getBlueprint(id) {
    return BLUEPRINTS.find(b => b.id === id) || null;
  }

  function isMaterial(q) {
    return q.type === 'short' && MA_YUAN_MATERIAL_STEMS.includes(q.stem);
  }

  function poolForSection(bp, items, sec) {
    if (bp.id === 'mayuan') {
      if (sec.key === 'material') return items.filter(x => isMaterial(x.q));
      if (sec.key === 'short') return items.filter(x => x.q.type === 'short' && !isMaterial(x.q));
    }
    return items.filter(x => x.q.type === sec.type);
  }

  function status(id) {
    const bp = getBlueprint(id);
    if (!bp) return { ready: false, error: '未找到这套模拟卷' };
    if (!bp.ready) return { ready: false, error: bp.pendingNote || '题库待补充', bp };
    const subject = findSubject(bp);
    if (!subject) return { ready: false, error: '还没有找到「' + bp.name + '」的题库', bp };
    const items = App.bank.items.filter(x => x.subject.id === subject.id);
    for (const sec of bp.sections) {
      const have = poolForSection(bp, items, sec).length;
      if (have < sec.count) {
        return { ready: false, error: '题库题量不足：' + sec.label + ' 需要 ' + sec.count + ' 题，当前有 ' + have + ' 题', bp, subject };
      }
    }
    return { ready: true, bp, subject, items };
  }

  function buildPaper(id) {
    const st = status(id);
    if (!st.ready) return { ok: false, error: st.error };
    const bp = st.bp;
    const scored = bp.scored !== false;
    const used = new Set();
    const picked = [];
    const sections = [];

    bp.sections.forEach((sec, sIdx) => {
      const pool = poolForSection(bp, st.items, sec).filter(x => !used.has(x.q.id));
      if (pool.length < sec.count) {
        return;
      }
      const chosen = U.shuffle(pool).slice(0, sec.count);
      const start = picked.length;
      chosen.forEach(x => {
        used.add(x.q.id);
        picked.push({
          q: x.q, subject: x.subject,
          sectionIndex: sIdx, sectionKey: sec.key, sectionLabel: sec.label,
          sectionShort: sec.short, per: sec.per, score: sec.score, subjective: !!sec.subjective
        });
      });
      sections.push({
        key: sec.key, label: sec.label, short: sec.short, type: sec.type,
        count: sec.count, per: sec.per, score: sec.score, subjective: !!sec.subjective,
        rule: sec.rule || '', start, end: picked.length
      });
    });

    if (picked.length !== countOf(bp)) return { ok: false, error: '组卷失败：题量不完整，请检查题库' };
    const objectiveFull = scored ? sections.filter(s => !s.subjective).reduce((n, s) => n + s.score, 0) : null;
    const subjectiveFull = scored ? sections.filter(s => s.subjective).reduce((n, s) => n + s.score, 0) : null;
    return {
      ok: true, blueprint: bp, blueprintId: bp.id,
      subjectId: st.subject.id, subjectName: st.subject.name,
      title: bp.title, items: picked, sections,
      total: picked.length, scored,
      totalScore: scored ? bp.totalScore : null,
      objectiveFull, subjectiveFull
    };
  }

  function buildResult(quiz, durationSec) {
    const bp = getBlueprint(quiz.blueprintId);
    const scored = bp ? bp.scored !== false : quiz.scored !== false;
    const items = quiz.items.map((item, i) => {
      const st = quiz.states[i];
      const sec = quiz.sections[item.sectionIndex];
      return {
        no: i + 1, q: item.q, subject: item.subject,
        given: st.given, skipped: !!st.skipped,
        correct: st.correct === true, status: st.status,
        sectionIndex: item.sectionIndex, sectionLabel: sec.label,
        subjective: !!sec.subjective
      };
    });

    const sections = quiz.sections.map(sec => {
      const seg = items.slice(sec.start, sec.end);
      const correct = sec.subjective ? 0 : seg.filter(x => x.correct === true).length;
      const answered = seg.filter(x => Quiz.isAnswered(x.q, x.given)).length;
      const got = sec.subjective || !scored ? null : correct * (sec.per || 0);
      return Object.assign({}, sec, { correct, answered, got });
    });

    const obj = sections.filter(s => !s.subjective);
    const subj = sections.filter(s => s.subjective);
    const objectiveTotal = obj.reduce((n, s) => n + s.count, 0);
    const subjectiveTotal = subj.reduce((n, s) => n + s.count, 0);
    const objectiveCorrect = obj.reduce((n, s) => n + s.correct, 0);
    const objectiveFull = scored ? obj.reduce((n, s) => n + s.score, 0) : null;
    const subjectiveFull = scored ? subj.reduce((n, s) => n + s.score, 0) : null;
    const objectiveScore = scored ? obj.reduce((n, s) => n + (s.got || 0), 0) : null;

    return {
      kind: 'mock', scored, quiz, blueprintId: quiz.blueprintId,
      durationSec: Math.max(0, Math.round(durationSec || 0)),
      items, sections,
      total: items.length,
      objectiveTotal, subjectiveTotal,
      objectiveCorrect, objectiveWrong: objectiveTotal - objectiveCorrect,
      objectiveScore, objectiveFull, subjectiveFull,
      scoreRate: scored ? U.pct(objectiveScore, objectiveFull) : null,
      accuracy: U.pct(objectiveCorrect, objectiveTotal),
      unanswered: items.filter(x => x.given == null).length
    };
  }

  App.Mock = {
    blueprints: BLUEPRINTS,
    get: getBlueprint,
    status, buildPaper, buildResult,
    isMaterial, countOf
  };
})();
