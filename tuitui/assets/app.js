(() => {
  'use strict';

  const DATA = Array.isArray(window.QUESTIONS) ? window.QUESTIONS : [];
  if (!DATA.length) {
    document.getElementById('content').innerHTML =
      '<section class="state-card"><p class="kicker">题库未载入</p><h2>没有找到题库数据。</h2><p>请确认 data.js 与 index.html 位于同一个文件夹中。</p></section>';
    return;
  }

  const CATEGORIES = ['定量分析', '位置分析', '四大类', '七提示', '立体图形'];
  const STORAGE_KEY = 'tgt100_state_v2';
  const STATE_VERSION = 5;
  const MASTERED_SAMPLE_RATE = 0.25;
  const byId = new Map(DATA.map((q) => [q.id, q]));
  const ALL_IDS = DATA.map((q) => q.id);
  const LETTERS = ['A', 'B', 'C', 'D'];

  const els = {
    content: document.getElementById('content'),
    modeLabel: document.getElementById('modeLabel'),
    roundTitle: document.getElementById('roundTitle'),
    progressText: document.getElementById('progressText'),
    orderHint: document.getElementById('orderHint'),
    prevTopBtn: document.getElementById('prevTopBtn'),
    statSolved: document.getElementById('statSolved'),
    statRate: document.getElementById('statRate'),
    wrongCountNav: document.getElementById('wrongCountNav'),
    favoriteCountNav: document.getElementById('favoriteCountNav'),
    moduleList: document.getElementById('moduleList'),
    moduleTools: document.getElementById('moduleTools'),
    sidebar: document.querySelector('.sidebar'),
    brandHome: document.getElementById('brandHome'),
    shuffleBtn: document.getElementById('shuffleBtn'),
    resetBtn: document.getElementById('resetBtn'),
    lightbox: document.getElementById('lightbox'),
    lightboxImage: document.getElementById('lightboxImage'),
    lightboxCaption: document.getElementById('lightboxCaption'),
    lightboxClose: document.getElementById('lightboxClose'),
    printDialog: document.getElementById('printDialog'),
    printDialogKicker: document.getElementById('printDialogKicker'),
    printDialogSource: document.getElementById('printDialogSource'),
    printCount: document.getElementById('printCount'),
    printSheet: document.getElementById('printSheet'),
  };

  function shuffle(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function labelFor(filter) {
    if (filter === 'all') return '随机练习';
    if (filter === 'wrong') return '错题重练';
    if (filter === 'favorites') return '收藏回顾';
    return filter;
  }

  function titleFor(filter) {
    if (filter === 'wrong') return '错过的，再拿回来。';
    if (filter === 'favorites') return '把收藏的题，再过一遍。';
    if (filter === 'all') return '把易错点，练成条件反射。';
    return `把「${filter}」练透。`;
  }

  function isCurrentlyMastered(record) {
    if (!record || !record.firstChoice) return false;
    if (typeof record.lastCorrect === 'boolean') return record.lastCorrect;
    return record.firstCorrect === true;
  }

  function randomPracticeIds(records) {
    const mandatory = [];
    const mastered = [];
    DATA.forEach((q) => {
      if (isCurrentlyMastered(records[q.id])) mastered.push(q.id);
      else mandatory.push(q.id);
    });
    if (!mastered.length) return mandatory;
    const reviewCount = Math.max(1, Math.round(mastered.length * MASTERED_SAMPLE_RATE));
    return mandatory.concat(shuffle(mastered).slice(0, reviewCount));
  }

  function poolFor(filter, records, favorites) {
    if (filter === 'all') return randomPracticeIds(records);
    if (filter === 'favorites') return favorites.slice();
    if (filter === 'wrong') {
      return DATA.filter((q) => records[q.id] && records[q.id].lastCorrect === false).map((q) => q.id);
    }
    return DATA.filter((q) => q.category === filter).map((q) => q.id);
  }

  function makeSession(filter, records, favorites) {
    const pool = poolFor(filter, records, favorites);
    const shouldShuffle = filter === 'all' || filter === 'wrong' || filter === 'favorites';
    return {
      filter,
      queue: shouldShuffle ? shuffle(pool) : pool,
      pos: 0,
      selected: null,
      revealed: false,
      round: [],
    };
  }

  function freshState(records = {}, favorites = []) {
    const filter = 'all';
    return {
      version: STATE_VERSION,
      records,
      favorites,
      moduleSessions: {},
      ...makeSession(filter, records, favorites),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return freshState();
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.records) return freshState();
      if (![2, 3, 4, STATE_VERSION].includes(parsed.version)) return freshState();

      const favorites = Array.isArray(parsed.favorites)
        ? [...new Set(parsed.favorites.map(Number).filter((id) => byId.has(id)))]
        : [];
      const allowed = new Set(['all', 'wrong', 'favorites', ...CATEGORIES]);
      const savedFilter = allowed.has(parsed.filter) ? parsed.filter : 'all';

      // 2/3 版没有“已答对题降权”和“模块原题序”，一次性重建当前轮次。
      if (parsed.version === 2 || parsed.version === 3) {
        return {
          version: STATE_VERSION,
          records: parsed.records,
          favorites,
          moduleSessions: {},
          ...makeSession(savedFilter, parsed.records, favorites),
        };
      }

      const hasValidQueue = Array.isArray(parsed.queue) && !parsed.queue.some((id) => !byId.has(id));
      if (!hasValidQueue) {
        return {
          version: STATE_VERSION,
          records: parsed.records,
          favorites,
          moduleSessions: {},
          ...makeSession(savedFilter, parsed.records, favorites),
        };
      }
      if (!parsed.queue.length && savedFilter !== 'wrong' && savedFilter !== 'favorites') {
        return {
          version: STATE_VERSION,
          records: parsed.records,
          favorites,
          moduleSessions: {},
          ...makeSession(savedFilter, parsed.records, favorites),
        };
      }

      if (savedFilter === 'favorites' && !favorites.length) {
        return {
          version: STATE_VERSION,
          records: parsed.records,
          favorites,
          moduleSessions: {},
          ...makeSession(savedFilter, parsed.records, favorites),
        };
      }

      const active = {
        queue: parsed.queue,
        pos: Math.max(0, Math.min(Number(parsed.pos) || 0, parsed.queue.length)),
        selected: LETTERS.includes(parsed.selected) ? parsed.selected : null,
        revealed: Boolean(parsed.revealed),
        round: Array.isArray(parsed.round) ? parsed.round : [],
      };

      // 4 版没有分模块存档，当前模块的进度先接管为新存档。
      const moduleSessions = {};
      if (parsed.moduleSessions && typeof parsed.moduleSessions === 'object' && !Array.isArray(parsed.moduleSessions)) {
        CATEGORIES.forEach((category) => {
          const saved = parsed.moduleSessions[category];
          if (!saved || !Array.isArray(saved.queue) || !saved.queue.length) return;
          if (saved.queue.some((id) => !byId.has(id))) return;
          moduleSessions[category] = {
            queue: saved.queue,
            pos: Math.max(0, Math.min(Number(saved.pos) || 0, saved.queue.length)),
            selected: LETTERS.includes(saved.selected) ? saved.selected : null,
            revealed: Boolean(saved.revealed),
            round: Array.isArray(saved.round) ? saved.round : [],
          };
        });
      }

      const result = {
        version: STATE_VERSION,
        records: parsed.records,
        favorites,
        moduleSessions,
        filter: savedFilter,
        ...active,
      };

      // 当前处在某个模块时，以顶层进度作为该模块的权威存档。
      if (CATEGORIES.includes(savedFilter)) {
        result.moduleSessions[savedFilter] = { ...active };
      }

      return result;
    } catch (error) {
      return freshState();
    }
  }

  let state = loadState();

  function sessionSnapshot() {
    return {
      queue: state.queue.slice(),
      pos: state.pos,
      selected: state.selected,
      revealed: state.revealed,
      round: Array.isArray(state.round) ? state.round.slice() : [],
    };
  }

  function syncActiveModuleSession() {
    if (!CATEGORIES.includes(state.filter) || !state.moduleSessions) return;
    state.moduleSessions[state.filter] = sessionSnapshot();
  }

  function saveState() {
    syncActiveModuleSession();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // 浏览器禁用本地存储时，练习本身仍然可用。
    }
  }

  saveState();

  function solvedCount() {
    return Object.values(state.records).filter((record) => record.firstChoice).length;
  }

  function wrongIds() {
    return Object.keys(state.records).filter((id) => state.records[id] && state.records[id].lastCorrect === false);
  }

  function isFavorite(id) {
    return state.favorites.includes(Number(id));
  }

  function accuracyLabel() {
    const done = Object.values(state.records).filter((record) => record.firstChoice);
    if (!done.length) return '—';
    const correct = done.filter((record) => record.firstCorrect).length;
    return `${Math.round((correct / done.length) * 100)}%`;
  }

  function statForCategory(category) {
    const total = DATA.filter((q) => q.category === category).length;
    const done = DATA.filter((q) => q.category === category && state.records[q.id] && state.records[q.id].firstChoice).length;
    return { total, done };
  }

  function renderSidebar() {
    const done = solvedCount();
    const wrong = wrongIds().length;
    els.statSolved.textContent = String(done);
    els.statRate.textContent = accuracyLabel();
    els.wrongCountNav.textContent = String(wrong);
    els.favoriteCountNav.textContent = String(state.favorites.length);

    document.querySelectorAll('.nav-item[data-filter]').forEach((button) => {
      button.classList.toggle('active', button.dataset.filter === state.filter);
      button.setAttribute('aria-current', button.dataset.filter === state.filter ? 'page' : 'false');
    });

    els.moduleList.innerHTML = CATEGORIES.map((category) => {
      const { total, done: categoryDone } = statForCategory(category);
      const pct = total ? Math.round((categoryDone / total) * 100) : 0;
      const active = state.filter === category ? ' active' : '';
      return `
        <button class="module-item${active}" type="button" data-filter="${escapeHtml(category)}" aria-current="${active ? 'page' : 'false'}">
          <span class="module-name">${escapeHtml(category)}</span>
          <span class="module-count">${categoryDone}/${total}</span>
          <span class="module-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        </button>`;
    }).join('');
  }

  function renderHeader() {
    els.modeLabel.textContent = labelFor(state.filter);
    els.roundTitle.textContent = titleFor(state.filter);
    const isCategory = CATEGORIES.includes(state.filter);
    const orderInfo = isCategory
      ? { text: '按原题序', title: '按原题本顺序排列，不再随机。' }
      : state.filter === 'all'
        ? { text: '已答对题降权', title: `已答对的题只随机抽取约 ${Math.round(MASTERED_SAMPLE_RATE * 100)}% 进入本轮；未做和错题全部进入。` }
        : state.filter === 'wrong'
          ? { text: '错题随机', title: '错题本内随机打乱。' }
          : { text: '随机顺序', title: '收藏夹内随机打乱。' };
    els.orderHint.textContent = orderInfo.text;
    els.orderHint.title = orderInfo.title;
    els.shuffleBtn.textContent = isCategory ? '重新开始本模块' : state.filter === 'wrong' ? '换一组错题' : '换一组顺序';
    if (!state.queue.length) {
      els.progressText.textContent = state.filter === 'wrong' ? '暂无错题' : state.filter === 'favorites' ? '暂无收藏' : '暂无题目';
    } else if (state.pos >= state.queue.length) {
      els.progressText.textContent = '本轮完成';
    } else {
      els.progressText.textContent = `第 ${state.pos + 1} / ${state.queue.length} 题`;
    }
    if (els.prevTopBtn) els.prevTopBtn.disabled = !state.queue.length || state.pos <= 0;
  }

  function currentQuestion() {
    if (state.pos < 0 || state.pos >= state.queue.length) return null;
    return byId.get(state.queue[state.pos]) || null;
  }

  function optionClass(letter, q) {
    const classes = ['choice'];
    if (!state.revealed) return classes.join(' ');
    if (letter === q.answer) classes.push('correct');
    else if (letter === state.selected) classes.push('selected-wrong');
    return classes.join(' ');
  }

  function optionState(letter, q) {
    if (!state.revealed) return '';
    if (letter === q.answer) return '正确答案';
    if (letter === state.selected) return '你的选择';
    return '';
  }

  function favoriteButton(q, inline = false) {
    const active = isFavorite(q.id);
    const idleLabel = inline ? '收藏本题' : '收藏';
    const activeLabel = inline ? '已收藏 · 点击取消' : '已收藏';
    const label = active ? activeLabel : idleLabel;
    return `
      <button class="fav-btn${inline ? ' fav-inline' : ''}${active ? ' is-fav' : ''}" type="button" data-action="favorite" data-favorite-id="${q.id}" data-fav-idle="${idleLabel}" data-fav-active="${activeLabel}" aria-pressed="${active}" title="${active ? '取消收藏' : '收藏本题'}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.3l-5.4 2.9 1-6.1L3.2 9.8l6.1-.9L12 3.4z"/></svg>
        <span class="fav-text">${label}</span>
      </button>`;
  }

  function autoOpenAnalysis(q) {
    return /下图|如下：|绿色部分|红色部分/.test(q.analysis || '');
  }

  function renderQuestion(q) {
    const isLast = state.pos === state.queue.length - 1;
    const choices = LETTERS.map((letter) => `
      <button class="${optionClass(letter, q)}" type="button" data-choice="${letter}" ${state.revealed ? 'disabled' : ''} aria-label="选项 ${letter}">
        <span class="choice-letter">${letter}</span>
        <span class="choice-state">${optionState(letter, q)}</span>
      </button>`).join('');

    let feedback = '';
    if (state.revealed) {
      const isCorrect = state.selected === q.answer;
      const resultClass = isCorrect ? 'is-correct' : 'is-wrong';
      const resultTitle = isCorrect ? '回答正确' : '回答错误';
      const mark = isCorrect ? '✓' : '×';
      const resultSub = isCorrect
        ? `正确答案 <b>${q.answer}</b>`
        : `正确答案是 <b>${q.answer}</b>，你选了 <b>${escapeHtml(state.selected || '')}</b>`;
      const meta = [
        q.source ? `<span>出处 <b>${escapeHtml(q.source)}</b></span>` : '',
        q.accuracy ? `<span>原题正确率 <b>${escapeHtml(q.accuracy)}</b></span>` : '',
      ].filter(Boolean).join('');
      const detailsOpen = autoOpenAnalysis(q) ? ' open' : '';
      feedback = `
        <section class="answer-panel" id="answerPanel" aria-label="作答结果与解析">
          <div class="verdict ${resultClass}">
            <span class="verdict-mark" aria-hidden="true">${mark}</span>
            <div class="verdict-text">
              <h3 class="verdict-title" tabindex="-1">${resultTitle}</h3>
              <p class="verdict-sub">${resultSub}</p>
            </div>
          </div>

          <div class="analysis-title">
            <h3>题目分析</h3>
            ${q.knowledge ? `<span class="kp-tag">${escapeHtml(q.knowledge)}</span>` : ''}
            ${favoriteButton(q, true)}
          </div>
          <p class="analysis-meta">${meta}</p>
          <p class="analysis-text">${escapeHtml(q.analysis)}</p>

          <details class="original"${detailsOpen}>
            <summary>查看含图原书解析</summary>
            <div class="original-body">
              <button class="image-button" type="button" data-zoom-src="${escapeHtml(q.aimg)}" data-zoom-caption="原书解析 · 含图版">
                <img src="${escapeHtml(q.aimg)}" alt="原书解析（含图）" loading="lazy">
                <span class="zoom-tag">点击放大</span>
              </button>
              <p class="original-note">文字解析为原书识别整理版；图示、分数和分组细节可对照上方原书解析。</p>
            </div>
          </details>

          <div class="next-row">
            <button class="secondary-btn step-back" type="button" data-action="prev"${state.pos <= 0 ? ' disabled' : ''}>← 上一题</button>
            <button class="primary-btn" id="nextButton" type="button" data-action="next">${isLast ? '完成本轮' : '下一题'}</button>
            <span class="next-hint"><kbd>Enter</kbd> 继续</span>
          </div>
        </section>`;
    }

    const category = escapeHtml(q.category);
    const stem = escapeHtml(q.stem);
    const qimg = escapeHtml(q.qimg);

    return `
      <article class="question-card" aria-labelledby="stem">
        <div class="q-head">
          <span class="q-category">${category}</span>
          <div class="q-head-right">
            <span class="q-number">本组第 ${state.pos + 1} 题</span>
            ${favoriteButton(q)}
          </div>
        </div>
        <h2 class="stem" id="stem" tabindex="-1">${stem}</h2>
        <div class="figure-wrap">
          <button class="image-button" type="button" data-zoom-src="${qimg}" data-zoom-caption="题目图形">
            <img src="${qimg}" alt="本题图形与四个选项" loading="eager">
            <span class="zoom-tag">点击放大</span>
          </button>
        </div>
        <div class="choice-area">
          <div class="choice-head">
            <span>选择答案</span>
            <small>键盘 A / B / C / D</small>
          </div>
          <div class="choices" role="group" aria-label="答案选项">
            ${choices}
          </div>
        </div>
        ${feedback}
      </article>`;
  }

  function renderEmptyWrong() {
    return `
      <section class="state-card">
        <p class="kicker">错题重练</p>
        <h2>错题本还是空的。</h2>
        <p>答错的题会自动出现在这里；重做正确后，它会自动移出。先从随机练习开始吧。</p>
        <div class="state-actions">
          <button class="primary-btn" type="button" data-action="start-all">去随机练习</button>
        </div>
      </section>`;
  }

  function renderEmptyFavorites() {
    return `
      <section class="state-card">
        <p class="kicker">收藏回顾</p>
        <h2>收藏夹还是空的。</h2>
        <p>看到值得回看的题，点题目右上角的星标，或者在解析区点“收藏本题”。收藏的题会出现在这里。</p>
        <div class="state-actions">
          <button class="primary-btn" type="button" data-action="start-all">去随机练习</button>
        </div>
      </section>`;
  }

  function renderFinish() {
    const total = state.round.length;
    const correct = state.round.filter((item) => item.correct).length;
    const rate = total ? Math.round((correct / total) * 100) : 0;
    const message = rate === 100 ? '漂亮，这一组全对。' : rate >= 80 ? '手感不错，错题再回看一遍。' : rate >= 60 ? '已经抓住大半，重点看错题。' : '先把错题吃透，比继续刷更快。';
    const actions = [
      `<button class="primary-btn" type="button" data-action="restart">再练一组</button>`,
      state.filter !== 'wrong' && wrongIds().length ? `<button class="secondary-btn" type="button" data-action="start-wrong">只练错题</button>` : '',
      state.filter !== 'all' ? `<button class="secondary-btn" type="button" data-action="start-all">回到全部题目</button>` : '',
      state.pos > 0 ? `<button class="secondary-btn" type="button" data-action="prev">回看上一题</button>` : '',
    ].filter(Boolean).join('');
    return `
      <section class="state-card">
        <p class="kicker">${state.filter === 'wrong' ? '错题重练' : state.filter === 'favorites' ? '收藏回顾' : '本轮完成'}</p>
        <h2>${message}</h2>
        <div class="finish-score">
          <strong class="finish-rate">${rate}%</strong>
          <div class="finish-detail">本轮共答 <b>${total}</b> 题，答对 <b>${correct}</b> 题。<br>累计已刷 <b>${solvedCount()}/100</b> 题，错题本现有 <b>${wrongIds().length}</b> 题。</div>
        </div>
        <div class="state-actions">${actions}</div>
      </section>`;
  }

  function renderContent() {
    renderHeader();
    if (!state.queue.length) {
      els.content.innerHTML = state.filter === 'wrong' ? renderEmptyWrong() : state.filter === 'favorites' ? renderEmptyFavorites() : renderFinish();
      return;
    }
    if (state.pos >= state.queue.length) {
      els.content.innerHTML = renderFinish();
      return;
    }
    const q = currentQuestion();
    if (!q) {
      state.queue = [];
      els.content.innerHTML = renderFinish();
      return;
    }
    els.content.innerHTML = renderQuestion(q);
  }

  function renderAll() {
    renderSidebar();
    renderContent();
    renderModuleTools();
  }

  function startSession(filter) {
    syncActiveModuleSession();
    state.filter = filter;
    const session = makeSession(filter, state.records, state.favorites);
    Object.assign(state, session);
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function switchFilter(filter) {
    if (filter === state.filter) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    syncActiveModuleSession();
    if (CATEGORIES.includes(filter) && state.moduleSessions && state.moduleSessions[filter]) {
      const session = state.moduleSessions[filter];
      state.filter = filter;
      state.queue = session.queue.slice();
      state.pos = session.pos;
      state.selected = session.selected;
      state.revealed = session.revealed;
      state.round = Array.isArray(session.round) ? session.round.slice() : [];
      saveState();
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    startSession(filter);
  }

  function renderModuleTools() {
    if (!els.moduleTools) return;
    if (state.filter === 'wrong' && wrongIds().length) {
      els.moduleTools.hidden = false;
      els.moduleTools.innerHTML = `
        <div class="module-tool-copy">
          <strong>错题本</strong>
          <span>共 ${wrongIds().length} 道，可打印空白重做卷或解析复习版。</span>
        </div>
        <button class="tool-btn" type="button" data-action="open-print" data-print-target="wrong">打印错题</button>`;
      return;
    }
    if (state.filter === 'favorites' && state.favorites.length) {
      els.moduleTools.hidden = false;
      els.moduleTools.innerHTML = `
        <div class="module-tool-copy">
          <strong>收藏夹</strong>
          <span>共 ${state.favorites.length} 道，可打印空白重做卷或解析复习版；点星标可取消收藏。</span>
        </div>
        <button class="tool-btn" type="button" data-action="open-print" data-print-target="favorites">打印收藏</button>`;
      return;
    }
    els.moduleTools.hidden = true;
    els.moduleTools.innerHTML = '';
  }

  function updateFavoriteButtons(id) {
    const active = isFavorite(id);
    document.querySelectorAll(`[data-favorite-id="${id}"]`).forEach((button) => {
      button.classList.toggle('is-fav', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.title = active ? '取消收藏' : '收藏本题';
      const text = button.querySelector('.fav-text');
      if (text) text.textContent = active ? button.dataset.favActive : button.dataset.favIdle;
    });
  }

  function toggleFavorite(id) {
    const qid = Number(id);
    const index = state.favorites.indexOf(qid);
    if (index >= 0) state.favorites.splice(index, 1);
    else state.favorites.push(qid);
    saveState();
    updateFavoriteButtons(qid);
    renderSidebar();
    renderModuleTools();
  }

  function printTargetIds(target) {
    if (target === 'favorites') return state.favorites.map(Number).sort((a, b) => a - b);
    return wrongIds().map(Number).sort((a, b) => a - b);
  }

  function openPrintDialog(target = 'wrong') {
    const normalized = target === 'favorites' ? 'favorites' : 'wrong';
    const ids = printTargetIds(normalized);
    if (!ids.length) return;
    els.printDialog.dataset.target = normalized;
    els.printDialogKicker.textContent = normalized === 'favorites' ? '收藏夹打印' : '错题打印';
    els.printDialogSource.textContent = normalized === 'favorites' ? '收藏夹' : '错题本';
    els.printCount.textContent = String(ids.length);
    if (typeof els.printDialog.showModal === 'function') els.printDialog.showModal();
  }

  function closePrintDialog() {
    if (els.printDialog.open) els.printDialog.close();
  }

  function printDateLabel() {
    const now = new Date();
    return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
  }

  function printCategorySummary(ids) {
    const set = new Set(ids);
    return CATEGORIES.map((category) => {
      const count = DATA.filter((q) => set.has(q.id) && q.category === category).length;
      return count ? `${category} ${count}` : '';
    }).filter(Boolean).join(' · ');
  }

  function printQuestionHtml(q, mode, target) {
    const record = state.records[q.id] || {};
    const yourChoice = record.lastChoice || record.firstChoice || '未作答';
    const label = `原题 ${q.id} · ${q.category}`;
    if (mode === 'redo') {
      return `
        <section class="print-question print-question-redo">
          <div class="print-q-label">${escapeHtml(label)}</div>
          <h2 class="print-stem">${escapeHtml(q.stem)}</h2>
          <img class="print-qimg" src="${escapeHtml(q.qimg)}" alt="题目图形">
          <div class="print-answer-row">
            <span>我的答案： <b>□ A　□ B　□ C　□ D</b></span>
            <span>用时：________</span>
          </div>
          <div class="print-error-row">${target === 'favorites' ? '复盘记录' : '错因记录'}：____________________________________________________________</div>
        </section>`;
    }
    const meta = [
      q.source ? `出处：${q.source}` : '',
      q.accuracy ? `原题正确率：${q.accuracy}` : '',
    ].filter(Boolean).join('　　');
    return `
      <section class="print-question print-question-detail">
        <div class="print-q-label">${escapeHtml(label)}${q.knowledge ? ` · ${escapeHtml(q.knowledge)}` : ''}</div>
        <h2 class="print-stem">${escapeHtml(q.stem)}</h2>
        <img class="print-qimg" src="${escapeHtml(q.qimg)}" alt="题目图形">
        <div class="print-result-row">
          <span>你的答案：<b class="print-wrong">${escapeHtml(yourChoice)}</b></span>
          <span>正确答案：<b class="print-correct">${q.answer}</b></span>
        </div>
        ${meta ? `<div class="print-meta">${escapeHtml(meta)}</div>` : ''}
        <div class="print-analysis"><strong>题目分析</strong><p>${escapeHtml(q.analysis)}</p></div>
        ${autoOpenAnalysis(q) ? `<img class="print-analysis-img" src="${escapeHtml(q.aimg)}" alt="原书解析（含图）">` : ''}
      </section>`;
  }

  function buildPrintSheet(mode, target) {
    const ids = printTargetIds(target);
    const body = ids.map((id) => printQuestionHtml(byId.get(id), mode, target)).join('');
    const summary = printCategorySummary(ids);
    const collection = target === 'favorites' ? '收藏题' : '错题';
    const title = mode === 'redo' ? `图推 · ${collection}重做卷` : `图推 · ${collection}解析复习版`;
    const subtitle = mode === 'redo'
      ? '不显示答案与解析，适合在纸上重新作答。做完后再回网页核对。'
      : '包含你的作答、正确答案与题目分析，适合直接复习。';
    return `
      <header class="print-header">
        <div class="print-brand">
          <span class="print-seal">图</span>
          <div>
            <h1>${title}</h1>
            <p>${subtitle}</p>
          </div>
        </div>
        <div class="print-summary">
          <strong>${ids.length} 道</strong>
          <span>${escapeHtml(summary)}</span>
          <span>${printDateLabel()}</span>
        </div>
      </header>
      <main class="print-body">${body}</main>`;
  }

  function waitForPrintImages(root) {
    const images = [...root.querySelectorAll('img')];
    return Promise.all(images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));
  }

  async function printCollection(target, mode) {
    if (mode !== 'redo' && mode !== 'detail') return;
    const normalized = target === 'favorites' ? 'favorites' : 'wrong';
    if (!printTargetIds(normalized).length) {
      closePrintDialog();
      return;
    }
    closePrintDialog();
    els.printSheet.innerHTML = buildPrintSheet(mode, normalized);
    els.printSheet.dataset.mode = mode;
    els.printSheet.dataset.target = normalized;
    await waitForPrintImages(els.printSheet);
    await new Promise((resolve) => setTimeout(resolve, 80));
    window.print();
  }

  function choose(letter) {
    if (state.revealed) return;
    const q = currentQuestion();
    if (!q) return;
    const correct = letter === q.answer;
    const now = Date.now();
    const rec = state.records[q.id] || {
      firstChoice: null,
      firstCorrect: null,
      lastChoice: null,
      lastCorrect: null,
      attempts: 0,
      wrongCount: 0,
      lastAt: 0,
    };
    if (!rec.firstChoice) {
      rec.firstChoice = letter;
      rec.firstCorrect = correct;
    }
    rec.lastChoice = letter;
    rec.lastCorrect = correct;
    rec.attempts = (Number(rec.attempts) || 0) + 1;
    if (!correct) rec.wrongCount = (Number(rec.wrongCount) || 0) + 1;
    rec.lastAt = now;
    state.records[q.id] = rec;
    state.selected = letter;
    state.revealed = true;
    if (!Array.isArray(state.round)) state.round = [];
    state.round.push({ id: q.id, choice: letter, correct });
    saveState();
    renderAll();
    requestAnimationFrame(() => {
      const panel = document.getElementById('answerPanel');
      if (!panel) return;
      const verdict = panel.querySelector('.verdict-title');
      if (verdict) verdict.focus({ preventScroll: true });
      const rect = panel.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.5) {
        panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  function roundResultFor(id) {
    if (!Array.isArray(state.round)) return null;
    for (let i = state.round.length - 1; i >= 0; i -= 1) {
      if (state.round[i].id === id) return state.round[i];
    }
    return null;
  }

  function applyRoundResult(id) {
    const result = roundResultFor(id);
    state.selected = result ? result.choice : null;
    state.revealed = Boolean(result);
  }

  function prevQuestion() {
    if (!state.queue.length || state.pos <= 0) return;
    state.pos -= 1;
    const q = currentQuestion();
    if (q) applyRoundResult(q.id);
    saveState();
    renderAll();
    const top = document.querySelector('.topbar');
    if (top) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
    requestAnimationFrame(() => {
      const stem = document.getElementById('stem');
      if (stem) stem.focus({ preventScroll: true });
    });
  }

  function nextQuestion() {
    if (!state.revealed) return;
    if (state.pos >= state.queue.length - 1) {
      state.pos = state.queue.length;
      state.selected = null;
      state.revealed = false;
    } else {
      state.pos += 1;
      const q = currentQuestion();
      if (q) applyRoundResult(q.id);
    }
    saveState();
    renderAll();
    const top = document.querySelector('.topbar');
    if (top) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openLightbox(src, caption) {
    if (!src) return;
    els.lightboxImage.src = src;
    els.lightboxImage.alt = caption || '图片预览';
    els.lightboxCaption.textContent = caption || '';
    if (typeof els.lightbox.showModal === 'function') {
      els.lightbox.showModal();
    }
  }

  function closeLightbox() {
    if (els.lightbox.open) els.lightbox.close();
  }

  document.addEventListener('click', (event) => {
    const zoom = event.target.closest('[data-zoom-src]');
    if (zoom) {
      openLightbox(zoom.dataset.zoomSrc, zoom.dataset.zoomCaption);
      return;
    }

    const filterButton = event.target.closest('[data-filter]');
    if (filterButton) {
      switchFilter(filterButton.dataset.filter);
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
    if (name === 'favorite') {
      toggleFavorite(action.dataset.favoriteId);
    } else if (name === 'open-print') {
      openPrintDialog(action.dataset.printTarget || 'wrong');
    } else if (name === 'next') {
      nextQuestion();
    } else if (name === 'prev') {
      prevQuestion();
    } else if (name === 'restart') {
      startSession(state.filter);
    } else if (name === 'start-all') {
      startSession('all');
    } else if (name === 'start-wrong') {
      startSession('wrong');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (els.lightbox.open || els.printDialog.open) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (!state.revealed && event.target instanceof Element && event.target.closest('input, textarea, select')) return;

    const key = event.key.toLowerCase();
    if (!state.revealed) {
      const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
      if (map[key]) {
        event.preventDefault();
        choose(map[key]);
      }
      return;
    }

    if (event.key === 'Enter') {
      const active = document.activeElement;
      const tag = active ? active.tagName.toLowerCase() : '';
      if (['button', 'summary', 'a', 'input', 'textarea', 'select'].includes(tag)) return;
      event.preventDefault();
      nextQuestion();
    }
  });

  els.printDialog.addEventListener('click', (event) => {
    const option = event.target.closest('[data-print-mode]');
    if (option) {
      const target = els.printDialog.dataset.target === 'favorites' ? 'favorites' : 'wrong';
      printCollection(target, option.dataset.printMode);
      return;
    }
    if (event.target === els.printDialog) closePrintDialog();
  });
  document.getElementById('printDialogClose').addEventListener('click', closePrintDialog);
  document.getElementById('printCancel').addEventListener('click', closePrintDialog);

  els.lightboxClose.addEventListener('click', closeLightbox);
  els.lightbox.addEventListener('click', (event) => {
    if (event.target === els.lightbox) closeLightbox();
  });

  els.brandHome.addEventListener('click', (event) => {
    event.preventDefault();
    startSession('all');
  });

  els.shuffleBtn.addEventListener('click', () => {
    startSession(state.filter);
  });

  els.resetBtn.addEventListener('click', () => {
    if (!window.confirm('确定清空成绩、错题和练习进度吗？收藏夹会保留。')) return;
    state = freshState({}, state.favorites);
    saveState();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  renderAll();
})();
