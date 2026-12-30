(() => {
  'use strict';

  const PRELOADED = Array.isArray(window.QUANT_QUESTIONS) ? window.QUANT_QUESTIONS : [];
  const KNOWLEDGE = window.QUANT_KNOWLEDGE && typeof window.QUANT_KNOWLEDGE === 'object'
    ? window.QUANT_KNOWLEDGE
    : {};
  const LETTERS = ['A', 'B', 'C', 'D'];
  const STORAGE_KEY = 'quant_wrongbook_v1';
  const STATE_VERSION = 4;

  const els = {
    content: document.getElementById('content'),
    questionList: document.getElementById('questionList'),
    statTotal: document.getElementById('statTotal'),
    statReview: document.getElementById('statReview'),
    statDone: document.getElementById('statDone'),
    listCount: document.getElementById('listCount'),
    currentTopic: document.getElementById('currentTopic'),
    progressText: document.getElementById('progressText'),
    addQuestionBtn: document.getElementById('addQuestionBtn'),
    brandHome: document.getElementById('brandHome'),
    dialog: document.getElementById('questionDialog'),
    form: document.getElementById('questionForm'),
    formKicker: document.getElementById('formKicker'),
    formTitle: document.getElementById('formTitle'),
    closeFormBtn: document.getElementById('closeFormBtn'),
    cancelFormBtn: document.getElementById('cancelFormBtn'),
    submitFormBtn: document.getElementById('submitFormBtn'),
    formSource: document.getElementById('formSource'),
    formLocation: document.getElementById('formLocation'),
    formModule: document.getElementById('formModule'),
    formKnowledgeRef: document.getElementById('formKnowledgeRef'),
    topicChips: document.getElementById('topicChips'),
    formTopicInput: document.getElementById('formTopicInput'),
    addTopicBtn: document.getElementById('addTopicBtn'),
    topicSuggestions: document.getElementById('topicSuggestions'),
    formStem: document.getElementById('formStem'),
    formA: document.getElementById('formA'),
    formB: document.getElementById('formB'),
    formC: document.getElementById('formC'),
    formD: document.getElementById('formD'),
    formAnswer: document.getElementById('formAnswer'),
    formWrongAnswer: document.getElementById('formWrongAnswer'),
    formAnalysis: document.getElementById('formAnalysis'),
    formTip: document.getElementById('formTip'),
    printBtn: document.getElementById('printBtn'),
    printDialog: document.getElementById('printDialog'),
    printCount: document.getElementById('printCount'),
    printDialogClose: document.getElementById('printDialogClose'),
    printCancel: document.getElementById('printCancel'),
    printSheet: document.getElementById('printSheet'),
    knowledgeList: document.getElementById('knowledgeList'),
    knowledgeCount: document.getElementById('knowledgeCount'),
    deletedBox: document.getElementById('deletedBox'),
    deletedCount: document.getElementById('deletedCount'),
    restoreDeletedBtn: document.getElementById('restoreDeletedBtn'),
  };

  function esc(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function cleanTopics(value) {
    const list = Array.isArray(value) ? value : (typeof value === 'string' ? [value] : []);
    return [...new Set(list.map((item) => String(item || '').trim()).filter(Boolean))];
  }

  function cleanQuestionPayload(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const stem = String(raw.stem || '').trim();
    if (!stem) return null;
    const options = raw.options || {};
    const cleanOptions = {};
    for (const letter of LETTERS) {
      const value = String(options[letter] || '').trim();
      if (!value) return null;
      cleanOptions[letter] = value;
    }
    if (!LETTERS.includes(raw.answer)) return null;
    return {
      source: String(raw.source || '未标注来源').trim() || '未标注来源',
      location: String(raw.location || '').trim(),
      module: String(raw.module || '').trim(),
      topics: cleanTopics(raw.topics ?? raw.topic),
      stem,
      options: cleanOptions,
      answer: raw.answer,
      myWrongAnswer: LETTERS.includes(raw.myWrongAnswer) ? raw.myWrongAnswer : '',
      analysis: String(raw.analysis || '').trim(),
      tip: String(raw.tip || '').trim(),
      knowledgeRef: String(raw.knowledgeRef || '').trim(),
    };
  }

  function cleanCustomQuestion(raw) {
    const base = cleanQuestionPayload(raw);
    if (!base) return null;
    return {
      ...base,
      id: String(raw.id || `u-${Date.now()}`),
      custom: true,
      createdAt: Number(raw.createdAt) || Date.now(),
    };
  }

  function freshState() {
    return {
      version: STATE_VERSION,
      custom: [],
      records: {},
      overrides: {},
      deleted: [],
      topicFilter: 'all',
      currentId: PRELOADED[0] ? PRELOADED[0].id : null,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return freshState();

      const custom = Array.isArray(parsed.custom)
        ? parsed.custom.map(cleanCustomQuestion).filter(Boolean)
        : [];
      const records = parsed.records && typeof parsed.records === 'object' ? parsed.records : {};
      const deleted = Array.isArray(parsed.deleted)
        ? [...new Set(parsed.deleted.filter((id) => typeof id === 'string' && id))]
        : [];

      const overrides = {};
      if (parsed.overrides && typeof parsed.overrides === 'object') {
        const preloadedIds = new Set(PRELOADED.map((q) => q.id));
        Object.keys(parsed.overrides).forEach((id) => {
          if (!preloadedIds.has(id)) return;
          const cleaned = cleanQuestionPayload(parsed.overrides[id]);
          if (cleaned) overrides[id] = cleaned;
        });
      }

      const all = [...PRELOADED, ...custom].filter((q) => !deleted.includes(q.id));
      const currentId = all.some((q) => q.id === parsed.currentId)
        ? parsed.currentId
        : (all[0] ? all[0].id : null);
      const topicFilter = typeof parsed.topicFilter === 'string' && parsed.topicFilter
        ? parsed.topicFilter
        : 'all';

      return { version: STATE_VERSION, custom, records, overrides, deleted, topicFilter, currentId };
    } catch (error) {
      return freshState();
    }
  }

  let state = loadState();
  let selected = null;
  let revealed = false;
  let editingId = null;
  let formTopics = [];
  let knowledgeModule = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      return false;
    }
  }

  function allQuestions() {
    const deleted = new Set(state.deleted || []);
    const preloaded = PRELOADED.map((q) => {
      const base = { ...q, topics: cleanTopics(q.topics ?? q.topic) };
      const override = state.overrides ? state.overrides[q.id] : null;
      return override ? { ...base, ...override } : base;
    });
    return [...preloaded, ...state.custom].filter((q) => !deleted.has(q.id));
  }

  function filteredQuestions() {
    const all = allQuestions();
    if (!state.topicFilter || state.topicFilter === 'all') return all;
    return all.filter((q) => (q.topics.length ? q.topics : ['未分类']).includes(state.topicFilter));
  }

  function moduleQuestions(moduleName) {
    return allQuestions().filter((q) => q.module === moduleName);
  }

  function moduleSeq(q) {
    if (!q || !q.module) return 0;
    const list = moduleQuestions(q.module);
    const index = list.findIndex((item) => item.id === q.id);
    return index >= 0 ? index + 1 : 0;
  }

  function findQuestion(id) {
    return allQuestions().find((q) => q.id === id) || null;
  }

  function currentQuestion() {
    const active = filteredQuestions();
    let q = active.find((item) => item.id === state.currentId) || null;
    if (!q) {
      q = active[0] || null;
      if (!q && state.topicFilter !== 'all') {
        state.topicFilter = 'all';
        q = allQuestions()[0] || null;
      }
      if (q) {
        state.currentId = q.id;
        saveState();
      }
    }
    return q;
  }

  function isDone(q) {
    const record = state.records[q.id];
    return Boolean(record && record.lastCorrect === true);
  }

  function stats() {
    const all = allQuestions();
    const done = all.filter(isDone).length;
    return { total: all.length, done, review: all.length - done };
  }

  function sourceLabel(q) {
    const source = q.source || '未标注来源';
    return q.location ? `${source} · ${q.location}` : source;
  }

  function renderSidebar() {
    if (knowledgeModule && !KNOWLEDGE[knowledgeModule]) knowledgeModule = null;
    const s = stats();
    const all = allQuestions();
    els.statTotal.textContent = String(s.total);
    els.statReview.textContent = String(s.review);
    els.statDone.textContent = String(s.done);
    els.listCount.textContent = `${s.total} 道`;
    els.printBtn.disabled = s.total === 0;
    if (els.deletedBox) {
      const deletedCount = (state.deleted || []).length;
      els.deletedBox.hidden = deletedCount === 0;
      els.deletedCount.textContent = String(deletedCount);
    }

    const groups = new Map();
    all.forEach((q) => {
      const topics = q.topics.length ? q.topics : ['未分类'];
      topics.forEach((topic) => {
        if (!groups.has(topic)) groups.set(topic, []);
        groups.get(topic).push(q);
      });
    });

    if (state.topicFilter !== 'all' && !groups.has(state.topicFilter)) {
      state.topicFilter = 'all';
      const active = filteredQuestions();
      if (!active.some((q) => q.id === state.currentId)) {
        state.currentId = active[0] ? active[0].id : null;
      }
      saveState();
    }

    const typeItems = [...groups.entries()].map(([topic, questions]) => {
      const done = questions.filter(isDone).length;
      const pct = questions.length ? Math.round((done / questions.length) * 100) : 0;
      const active = !knowledgeModule && state.topicFilter === topic;
      return `
        <button class="module-item${active ? ' active' : ''}" type="button" data-topic-filter="${esc(topic)}" aria-current="${active ? 'page' : 'false'}">
          <span class="module-name">${esc(topic)}</span>
          <span class="module-count">${done}/${questions.length}</span>
          <span class="module-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        </button>`;
    }).join('');

    els.questionList.innerHTML = `
      <button class="nav-item${!knowledgeModule && state.topicFilter === 'all' ? ' active' : ''}" type="button" data-topic-filter="all" aria-current="${!knowledgeModule && state.topicFilter === 'all' ? 'page' : 'false'}">
        <span><i class="dot" aria-hidden="true"></i>全部错题</span>
        <em>${s.total}</em>
      </button>
      <div class="module-list">${typeItems}</div>`;

    const knowledgeNames = Object.keys(KNOWLEDGE);
    els.knowledgeCount.textContent = String(knowledgeNames.length);
    els.knowledgeList.innerHTML = knowledgeNames.map((name) => {
      const active = knowledgeModule === name;
      return `
        <button class="nav-item knowledge-item${active ? ' active' : ''}" type="button" data-knowledge-module="${esc(name)}" aria-current="${active ? 'page' : 'false'}">
          <span><i class="dot" aria-hidden="true"></i>${esc(KNOWLEDGE[name].title || name)}</span>
          <em>知识点</em>
        </button>`;
    }).join('');
  }

  function renderHeader() {
    if (knowledgeModule && KNOWLEDGE[knowledgeModule]) {
      els.currentTopic.textContent = `${knowledgeModule}知识点`;
      els.progressText.textContent = '模块知识';
      return;
    }
    const active = filteredQuestions();
    const q = currentQuestion();
    if (!q) {
      els.currentTopic.textContent = '—';
      els.progressText.textContent = '暂无错题';
      return;
    }
    els.currentTopic.textContent = state.topicFilter !== 'all'
      ? state.topicFilter
      : (q.topics[0] || '数量关系');
    els.progressText.textContent = `第 ${active.findIndex((item) => item.id === q.id) + 1} / ${active.length} 题`;
  }

  function optionClass(letter, q) {
    const classes = ['option'];
    if (!revealed) return classes.join(' ');
    if (letter === q.answer) classes.push('correct');
    else if (letter === selected) classes.push('selected-wrong');
    return classes.join(' ');
  }

  function renderQuestion(q) {
    const options = LETTERS.map((letter) => `
      <button class="${optionClass(letter, q)}" type="button" data-choice="${letter}" ${revealed ? 'disabled' : ''} aria-label="选项 ${letter}">
        <span class="option-letter">${letter}</span>
        <span class="option-text">${esc(q.options[letter])}</span>
      </button>`).join('');

    const all = filteredQuestions();
    const index = all.findIndex((item) => item.id === q.id);
    const done = isDone(q);
    const record = state.records[q.id] || null;

    let feedback = '';
    if (revealed) {
      let verdictClass = 'is-review';
      let verdictMark = '→';
      let verdictTitle = '参考答案';
      let verdictSub = `正确答案是 <b>${q.answer}</b>（${esc(q.options[q.answer])}）`;
      if (selected) {
        if (selected === q.answer) {
          verdictClass = 'is-correct';
          verdictMark = '✓';
          verdictTitle = '回答正确';
          verdictSub = `你选了 <b>${selected}</b>（${esc(q.options[selected])}），这道题已经做对。`;
        } else {
          verdictClass = 'is-wrong';
          verdictMark = '×';
          verdictTitle = '回答错误';
          verdictSub = `正确答案是 <b>${q.answer}</b>（${esc(q.options[q.answer])}），你选了 <b>${selected}</b>（${esc(q.options[selected])}）。`;
        }
      }
      feedback = `
        <section class="answer-panel" aria-label="答案与解析">
          <div class="verdict ${verdictClass}">
            <span class="verdict-mark" aria-hidden="true">${verdictMark}</span>
            <div>
              <h3 class="verdict-title" tabindex="-1">${verdictTitle}</h3>
              <p class="verdict-sub">${verdictSub}</p>
            </div>
          </div>

          ${q.knowledgeRef ? `<div class="knowledge-ref-line">
            <span>对应知识点</span>
            <strong>${esc(q.knowledgeRef)}</strong>
            ${q.module && KNOWLEDGE[q.module] ? `<button class="knowledge-ref-btn" type="button" data-knowledge-module="${esc(q.module)}">查看</button>` : ''}
          </div>` : ''}

          <div class="analysis-title">
            <h3>题目解析</h3>
            <span>${esc(q.topics.join(' · ') || '数量关系')}</span>
          </div>
          <p class="analysis-text">${esc(q.analysis || '这道题暂时还没有填写解析。')}</p>
          ${q.tip ? `<div class="tip-box"><strong>易错提醒</strong><p>${esc(q.tip)}</p></div>` : ''}
          <p class="source-note">来源：${esc(sourceLabel(q))}${q.myWrongAnswer ? ` · 当时错选：${q.myWrongAnswer}` : ''}<br>解析按题意整理；如原资料另有答案，以原资料为准。</p>
          <div class="after-actions">
            <button class="secondary-btn" type="button" data-action="retry">再做一次</button>
          </div>
        </section>`;
    }

    const actions = `<div class="card-actions">
      <button class="text-action" type="button" data-action="edit-question" data-question-id="${esc(q.id)}">编辑</button>
      <button class="text-action danger" type="button" data-action="delete-question" data-question-id="${esc(q.id)}">删除</button>
    </div>`;

    return `
      <article class="question-card" aria-labelledby="stem">
        <header class="card-head">
          <div class="source-line">
            <span class="source-tag">${esc(q.source || '未标注来源')}</span>
            ${q.location ? `<span class="location-tag">${esc(q.location)}</span>` : ''}
            ${q.module ? `<span class="module-seq">${esc(q.module)} 第 ${moduleSeq(q)} 题</span>` : ''}
            ${q.module && KNOWLEDGE[q.module] ? `<button class="knowledge-link" type="button" data-knowledge-module="${esc(q.module)}" aria-label="查看${esc(q.module)}知识点">知识点</button>` : ''}
          </div>
          ${actions}
        </header>

        <div class="meta-row">
          ${q.topics.map((topic) => `<span class="topic-tag">${esc(topic)}</span>`).join('')}
          ${q.myWrongAnswer ? `<span class="wrong-tag">当时错选 ${q.myWrongAnswer}</span>` : ''}
          <span class="status-tag${done ? ' done' : ''}">${done ? '已做对' : '待复习'}</span>
        </div>

        <h2 class="stem" id="stem" tabindex="-1">${esc(q.stem)}</h2>

        <div class="options" role="group" aria-label="选项">
          ${options}
        </div>

        ${!revealed ? `
          <div class="review-entry">
            <span>先自己做一遍，再核对答案</span>
            <button class="look-btn" type="button" data-action="reveal">直接看解析</button>
          </div>` : feedback}

        <div class="card-nav">
          <button class="secondary-btn" type="button" data-action="prev-question" ${index <= 0 ? 'disabled' : ''}>← 上一题</button>
          <span class="nav-hint">${record ? `本题已作答 ${record.attempts || 1} 次` : '还没有重做记录'}</span>
          <button class="secondary-btn" type="button" data-action="next-question" ${index >= all.length - 1 ? 'disabled' : ''}>下一题 →</button>
        </div>
      </article>`;
  }

  function renderKnowledgePanel(moduleName) {
    const data = KNOWLEDGE[moduleName];
    if (!data) return '';
    const cores = (Array.isArray(data.cores) ? data.cores : []).map((core) => {
      const items = Array.isArray(core.items) ? core.items : [];
      return `
        <article class="knowledge-core">
          <span class="knowledge-core-no">${esc(core.index || '')}</span>
          <h3>${esc(core.title || '')}</h3>
          ${core.formula ? `<div class="knowledge-formula">${esc(core.formula)}</div>` : ''}
          ${items.length ? `<ul class="knowledge-list">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
        </article>`;
    }).join('');

    const models = Array.isArray(data.models) && data.models.length ? `
      <section class="knowledge-models">
        <div class="knowledge-section-head">
          <p class="knowledge-kicker">常见模型</p>
          <h3>混合之后，找对分母</h3>
        </div>
        <div class="knowledge-model-grid">
          ${data.models.map((model) => {
            const items = Array.isArray(model.items) ? model.items : [];
            return `
              <article class="knowledge-model">
                <h4>${esc(model.title || '')}</h4>
                ${model.desc ? `<p class="knowledge-model-desc">${esc(model.desc)}</p>` : ''}
                ${items.length ? `<ul class="knowledge-list">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
                ${model.tip ? `<p class="knowledge-model-tip"><strong>tips</strong>${esc(model.tip)}</p>` : ''}
              </article>`;
          }).join('')}
        </div>
      </section>` : '';

    return `
      <article class="knowledge-sheet">
        <header class="knowledge-head">
          <div>
            <p class="knowledge-kicker">模块知识点</p>
            <h2>${esc(data.title || moduleName)}<small>知识点</small></h2>
            ${data.intro ? `<p class="knowledge-intro">${esc(data.intro)}</p>` : ''}
          </div>
          <button class="secondary-btn" type="button" data-action="close-knowledge">← 返回错题</button>
        </header>

        <section class="knowledge-cores-section">
          <div class="knowledge-section-head">
            <p class="knowledge-kicker">先记核心</p>
            <h3>三条核心关系</h3>
          </div>
          <div class="knowledge-cores">${cores}</div>
        </section>

        ${models}

        <section class="knowledge-module-questions">
          <div class="knowledge-section-head">
            <p class="knowledge-kicker">本模块题目</p>
            <h3>按题号回看</h3>
          </div>
          <div class="module-question-list">
            ${moduleQuestions(moduleName).map((q, index) => `
              <button class="module-question" type="button" data-knowledge-question="${esc(q.id)}">
                <b>${index + 1}</b>
                <span class="module-question-main">
                  <span class="module-question-title">${esc(q.location || q.source || '未标注位置')}</span>
                  <span class="module-question-topics">${esc(q.topics.join(' · ') || '未分类')}</span>
                </span>
              </button>`).join('')}
          </div>
        </section>

        <footer class="knowledge-foot">
          <span>根据模块知识点图提取整理</span>
          <button class="secondary-btn" type="button" data-action="close-knowledge">返回错题</button>
        </footer>
      </article>`;
  }

  function renderContent() {
    if (knowledgeModule && KNOWLEDGE[knowledgeModule]) {
      els.content.innerHTML = renderKnowledgePanel(knowledgeModule);
      return;
    }
    const q = currentQuestion();
    if (!q) {
      els.content.innerHTML = `
        <section class="state-card">
          <h2>错题本还是空的。</h2>
          <p>点击左侧“添加错题”，把做错的数量题先记下来。</p>
        </section>`;
      return;
    }
    els.content.innerHTML = renderQuestion(q);
  }

  function renderAll() {
    renderSidebar();
    renderHeader();
    renderContent();
  }

  function changeTopicFilter(filter) {
    const next = filter === 'all' ? 'all' : filter;
    knowledgeModule = null;
    state.topicFilter = next;
    const active = filteredQuestions();
    if (!active.some((q) => q.id === state.currentId)) {
      state.currentId = active[0] ? active[0].id : null;
    }
    selected = null;
    revealed = false;
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openKnowledge(moduleName) {
    if (!KNOWLEDGE[moduleName]) return;
    knowledgeModule = moduleName;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeKnowledge() {
    knowledgeModule = null;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openQuestionFromKnowledge(id) {
    const q = findQuestion(id);
    if (!q) return;
    state.topicFilter = 'all';
    state.currentId = id;
    knowledgeModule = null;
    selected = null;
    revealed = false;
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectQuestion(id) {
    if (!findQuestion(id)) return;
    knowledgeModule = null;
    if (id === state.currentId) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    state.currentId = id;
    selected = null;
    revealed = false;
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function choose(letter) {
    if (revealed) return;
    const q = currentQuestion();
    if (!q) return;
    selected = letter;
    revealed = true;
    const correct = letter === q.answer;
    const record = state.records[q.id] || { attempts: 0 };
    record.attempts = (Number(record.attempts) || 0) + 1;
    record.lastChoice = letter;
    record.lastCorrect = correct;
    record.updatedAt = Date.now();
    state.records[q.id] = record;
    saveState();
    renderAll();
    requestAnimationFrame(() => {
      const title = document.querySelector('.verdict-title');
      if (title) title.focus({ preventScroll: true });
    });
  }

  function revealAnswer() {
    if (revealed) return;
    selected = null;
    revealed = true;
    renderAll();
    requestAnimationFrame(() => {
      const title = document.querySelector('.verdict-title');
      if (title) title.focus({ preventScroll: true });
    });
  }

  function retryQuestion() {
    selected = null;
    revealed = false;
    renderAll();
  }

  function navigate(direction) {
    const all = filteredQuestions();
    const index = all.findIndex((q) => q.id === state.currentId);
    const target = all[index + direction];
    if (target) selectQuestion(target.id);
  }

  function openPrintDialog() {
    const count = allQuestions().length;
    if (!count) return;
    els.printCount.textContent = String(count);
    if (typeof els.printDialog.showModal === 'function') els.printDialog.showModal();
  }

  function closePrintDialog() {
    if (els.printDialog.open) els.printDialog.close();
  }

  function printDateLabel() {
    const now = new Date();
    return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
  }

  function printTypeSummary(questions) {
    const counts = new Map();
    questions.forEach((q) => {
      const topics = q.topics.length ? q.topics : ['未分类'];
      topics.forEach((topic) => counts.set(topic, (counts.get(topic) || 0) + 1));
    });
    return [...counts.entries()].map(([topic, count]) => `${topic} ${count}`).join(' · ');
  }

  function printQuestionHtml(q, mode) {
    const topics = q.topics.length ? q.topics.join(' / ') : '未分类';
    const seq = moduleSeq(q);
    const moduleLabel = q.module ? `${q.module}第 ${seq} 题` : '';
    const label = [sourceLabel(q), topics, moduleLabel].filter(Boolean).join(' · ');
    const optionList = LETTERS.map((letter) => `
      <div class="print-option-line">
        <b>${letter}.</b>
        <span>${esc(q.options[letter])}</span>
        ${mode === 'detail' && letter === q.answer ? '<em>✓</em>' : ''}
      </div>`).join('');

    if (mode === 'redo') {
      return `
        <section class="print-question print-question-redo">
          <div class="print-q-label">${esc(label)}</div>
          <h2 class="print-stem">${esc(q.stem)}</h2>
          <div class="print-opt-list">${optionList}</div>
          <div class="print-answer-row">
            <span>我的答案：<b>□ A　□ B　□ C　□ D</b></span>
            <span>用时：________</span>
          </div>
          <div class="print-error-row">复盘记录：____________________________________________________________</div>
        </section>`;
    }

    const record = state.records[q.id] || null;
    const recent = record && record.lastChoice ? `最近作答：${record.lastChoice}` : '';
    return `
      <section class="print-question print-question-detail">
        <div class="print-q-label">${esc(label)}</div>
        <h2 class="print-stem">${esc(q.stem)}</h2>
        <div class="print-opt-list">${optionList}</div>
        <div class="print-result-row">
          <span>正确答案：<b class="print-correct">${q.answer}</b>（${esc(q.options[q.answer])}）</span>
          ${q.myWrongAnswer ? `<span>当时错选：${q.myWrongAnswer}</span>` : ''}
          ${recent ? `<span>${recent}</span>` : ''}
        </div>
        ${q.knowledgeRef ? `<div class="print-knowledge-ref">对应知识点：${esc(q.knowledgeRef)}</div>` : ''}
        <div class="print-analysis"><strong>题目解析</strong><p>${esc(q.analysis || '暂无解析')}</p></div>
        ${q.tip ? `<div class="print-tip"><strong>易错提醒</strong><p>${esc(q.tip)}</p></div>` : ''}
      </section>`;
  }

  function buildPrintSheet(mode) {
    const questions = allQuestions();
    const body = questions.map((q) => printQuestionHtml(q, mode)).join('');
    const title = mode === 'redo' ? '数量错题本 · 空白重做卷' : '数量错题本 · 解析复习版';
    const subtitle = mode === 'redo'
      ? '不显示答案与解析，适合先重新作答，再回网页核对。'
      : '包含正确答案、题目解析和易错提醒，适合直接复习。';
    return `
      <header class="print-header">
        <div class="print-brand">
          <span class="print-seal">数</span>
          <div>
            <h1>${title}</h1>
            <p>${subtitle}</p>
          </div>
        </div>
        <div class="print-summary">
          <strong>${questions.length} 道</strong>
          <span>${esc(printTypeSummary(questions))}</span>
          <span>${printDateLabel()}</span>
        </div>
      </header>
      <main class="print-body">${body}</main>`;
  }

  function printCollection(mode) {
    if (mode !== 'redo' && mode !== 'detail') return;
    if (!allQuestions().length) {
      closePrintDialog();
      return;
    }
    closePrintDialog();
    els.printSheet.innerHTML = buildPrintSheet(mode);
    els.printSheet.dataset.mode = mode;
    window.print();
  }

  function populateModuleOptions(value = '') {
    const modules = [...new Set([
      ...Object.keys(KNOWLEDGE),
      ...allQuestions().map((q) => q.module).filter(Boolean)
    ])];
    els.formModule.innerHTML = '<option value="">未指定</option>' + modules.map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
    els.formModule.value = modules.includes(value) ? value : '';
  }

  function renderFormTopics() {
    els.topicChips.innerHTML = formTopics.length
      ? formTopics.map((topic, index) => `
          <span class="topic-chip">
            ${esc(topic)}
            <button type="button" data-remove-topic="${index}" aria-label="移除题型 ${esc(topic)}">×</button>
          </span>`).join('')
      : '<span class="topic-empty">暂未添加题型</span>';
  }

  function populateTopicSuggestions() {
    const topics = [...new Set(allQuestions().flatMap((q) => q.topics))];
    els.topicSuggestions.innerHTML = topics.map((topic) => `<option value="${esc(topic)}"></option>`).join('');
  }

  function addTopicFromInput() {
    const raw = els.formTopicInput.value.trim();
    if (!raw) return;
    const parts = raw.split(/[，,、;；]/).map((item) => item.trim()).filter(Boolean);
    formTopics = [...new Set([...formTopics, ...parts])];
    els.formTopicInput.value = '';
    renderFormTopics();
    els.formTopicInput.focus();
  }

  function openAddForm() {
    editingId = null;
    els.form.reset();
    formTopics = [];
    els.formKicker.textContent = '添加错题';
    els.formTitle.textContent = '录入一道数量错题';
    els.submitFormBtn.textContent = '保存错题';
    const q = currentQuestion();
    if (q) els.formSource.value = q.source || '';
    if (els.formSource.value === '未标注来源') els.formSource.value = '';
    els.formModule.value = '';
    els.formKnowledgeRef.value = '';
    populateModuleOptions(q ? q.module : '');
    els.formAnswer.value = 'A';
    els.formWrongAnswer.value = '';
    renderFormTopics();
    populateTopicSuggestions();
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    requestAnimationFrame(() => els.formSource.focus());
  }

  function openEditForm(id) {
    const q = findQuestion(id);
    if (!q) return;
    editingId = id;
    els.formKicker.textContent = '编辑错题';
    els.formTitle.textContent = '修改这道错题';
    els.submitFormBtn.textContent = '保存修改';
    els.formSource.value = q.source || '';
    els.formLocation.value = q.location || '';
    populateModuleOptions(q.module || '');
    els.formKnowledgeRef.value = q.knowledgeRef || '';
    formTopics = q.topics.slice();
    els.formStem.value = q.stem || '';
    els.formA.value = q.options.A || '';
    els.formB.value = q.options.B || '';
    els.formC.value = q.options.C || '';
    els.formD.value = q.options.D || '';
    els.formAnswer.value = q.answer || 'A';
    els.formWrongAnswer.value = q.myWrongAnswer || '';
    els.formAnalysis.value = q.analysis || '';
    els.formTip.value = q.tip || '';
    renderFormTopics();
    populateTopicSuggestions();
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    requestAnimationFrame(() => els.formStem.focus());
  }

  function closeForm() {
    if (els.dialog.open) els.dialog.close();
  }

  function submitForm(event) {
    event.preventDefault();
    if (!els.form.reportValidity()) return;
    const options = {
      A: els.formA.value.trim(),
      B: els.formB.value.trim(),
      C: els.formC.value.trim(),
      D: els.formD.value.trim(),
    };
    if (!LETTERS.every((letter) => options[letter])) {
      window.alert('请把 A、B、C、D 四个选项都填写完整。');
      return;
    }

    const payload = {
      source: els.formSource.value.trim() || '未标注来源',
      location: els.formLocation.value.trim(),
      module: els.formModule.value,
      knowledgeRef: els.formKnowledgeRef.value.trim(),
      topics: cleanTopics(formTopics),
      stem: els.formStem.value.trim(),
      options,
      answer: els.formAnswer.value,
      myWrongAnswer: els.formWrongAnswer.value,
      analysis: els.formAnalysis.value.trim(),
      tip: els.formTip.value.trim(),
    };

    if (editingId) {
      const targetCustom = state.custom.find((q) => q.id === editingId);
      const oldQuestion = findQuestion(editingId);
      if (!oldQuestion) return;
      if (oldQuestion.answer !== payload.answer) delete state.records[editingId];
      if (targetCustom) {
        Object.assign(targetCustom, payload);
      } else {
        state.overrides[editingId] = payload;
      }
      state.currentId = editingId;
    } else {
      const newQuestion = {
        ...payload,
        id: `u-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        custom: true,
        createdAt: Date.now(),
      };
      state.custom.push(newQuestion);
      state.currentId = newQuestion.id;
    }
    if (state.topicFilter !== 'all' && !filteredQuestions().some((q) => q.id === state.currentId)) {
      state.topicFilter = 'all';
    }
    knowledgeModule = null;
    selected = null;
    revealed = false;
    if (!saveState()) window.alert('保存失败：浏览器本地存储不可用或空间不足。');
    closeForm();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function deleteQuestion(id) {
    const q = findQuestion(id);
    if (!q) return;
    if (!window.confirm('确定从错题本删除这道题吗？删除后可以在左侧“已删除”里恢复。')) return;
    const all = filteredQuestions();
    const index = all.findIndex((item) => item.id === id);
    if (!Array.isArray(state.deleted)) state.deleted = [];
    if (!state.deleted.includes(id)) state.deleted.push(id);
    if (state.currentId === id) {
      let remaining = filteredQuestions();
      if (!remaining.length && state.topicFilter !== 'all') {
        state.topicFilter = 'all';
        remaining = allQuestions();
      }
      const next = remaining[Math.min(index, remaining.length - 1)] || remaining[remaining.length - 1];
      state.currentId = next ? next.id : null;
    }
    selected = null;
    revealed = false;
    saveState();
    renderAll();
  }

  function restoreDeleted() {
    if (!Array.isArray(state.deleted) || !state.deleted.length) return;
    state.deleted = [];
    if (state.topicFilter !== 'all' && !filteredQuestions().length) {
      state.topicFilter = 'all';
    }
    if (!findQuestion(state.currentId)) {
      const active = filteredQuestions();
      const all = allQuestions();
      state.currentId = active[0] ? active[0].id : (all[0] ? all[0].id : null);
    }
    selected = null;
    revealed = false;
    saveState();
    renderAll();
  }

  els.addQuestionBtn.addEventListener('click', openAddForm);
  els.printBtn.addEventListener('click', openPrintDialog);
  els.printDialogClose.addEventListener('click', closePrintDialog);
  els.printCancel.addEventListener('click', closePrintDialog);
  els.printDialog.addEventListener('click', (event) => {
    if (event.target === els.printDialog) closePrintDialog();
    const option = event.target.closest('[data-print-mode]');
    if (option) printCollection(option.dataset.printMode);
  });
  els.restoreDeletedBtn.addEventListener('click', restoreDeleted);
  els.addTopicBtn.addEventListener('click', addTopicFromInput);
  els.formTopicInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addTopicFromInput();
    }
  });
  els.topicChips.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-topic]');
    if (!button) return;
    formTopics.splice(Number(button.dataset.removeTopic), 1);
    renderFormTopics();
  });
  els.brandHome.addEventListener('click', (event) => {
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  els.closeFormBtn.addEventListener('click', closeForm);
  els.cancelFormBtn.addEventListener('click', closeForm);
  els.form.addEventListener('submit', submitForm);
  els.dialog.addEventListener('click', (event) => {
    if (event.target === els.dialog) closeForm();
  });

  document.addEventListener('click', (event) => {
    const knowledgeQuestion = event.target.closest('[data-knowledge-question]');
    if (knowledgeQuestion) {
      openQuestionFromKnowledge(knowledgeQuestion.dataset.knowledgeQuestion);
      return;
    }
    const knowledgeButton = event.target.closest('[data-knowledge-module]');
    if (knowledgeButton) {
      openKnowledge(knowledgeButton.dataset.knowledgeModule);
      return;
    }
    const filterButton = event.target.closest('[data-topic-filter]');
    if (filterButton) {
      changeTopicFilter(filterButton.dataset.topicFilter);
      return;
    }
    const item = event.target.closest('[data-question-id]');
    if (item && !event.target.closest('[data-action]')) {
      selectQuestion(item.dataset.questionId);
      return;
    }
    const choice = event.target.closest('[data-choice]');
    if (choice && !choice.disabled) {
      choose(choice.dataset.choice);
      return;
    }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    const name = action.dataset.action;
    if (name === 'close-knowledge') closeKnowledge();
    else if (name === 'reveal') revealAnswer();
    else if (name === 'retry') retryQuestion();
    else if (name === 'prev-question') navigate(-1);
    else if (name === 'next-question') navigate(1);
    else if (name === 'edit-question') openEditForm(action.dataset.questionId);
    else if (name === 'delete-question') deleteQuestion(action.dataset.questionId);
  });

  document.addEventListener('keydown', (event) => {
    if (els.dialog.open || els.printDialog.open) return;
    if (knowledgeModule) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeKnowledge();
      }
      return;
    }
    if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowLeft') { navigate(-1); return; }
    if (event.key === 'ArrowRight') { navigate(1); return; }
    if (revealed) return;
    const key = event.key.toLowerCase();
    const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    if (map[key]) {
      event.preventDefault();
      choose(map[key]);
    }
  });

  saveState();
  renderAll();
})();
