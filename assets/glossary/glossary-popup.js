/* ==========================================================================
   FIM 개운연구소 · 218 통합 용어사전 팝업
   - 정적 본문 텍스트 노드만 스캔해 용어사전 등록 용어를 찾아 <gl-t class="gl-term">로 감쌉니다(페이지 span CSS 회피).
   - 클릭/탭(또는 Enter·Space) → 한글 · 漢字 · English · 1줄 쉬운 뜻 팝업
     · 모바일(≤640px): 바텀시트 / 데스크톱: 클릭한 용어 근처 팝오버
   - 입력/버튼/링크/H1/코드/이미지·계산 결과(aria-live) 영역은 건드리지 않습니다.
   - 한 화면 구역(section·article·header) 안에서 같은 용어는 첫 등장 1회만 밑줄.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__fimGlossaryLoaded) return;
  window.__fimGlossaryLoaded = true;

  var script = document.currentScript;
  var DATA_URL = (script && script.getAttribute('data-src')) || '/assets/glossary/glossary-data.json';
  var GLOSSARY_URL = (script && script.getAttribute('data-glossary-url')) || '/glossary/';
  var MOBILE_MQ = '(max-width: 640px)';

  /* ── 스캔 제외 대상 ─────────────────────────────────────────────────── */
  var EXCLUDE_TAGS = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, HEAD: 1, TITLE: 1, META: 1, LINK: 1,
    TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, OPTGROUP: 1, BUTTON: 1, A: 1,
    CODE: 1, PRE: 1, KBD: 1, SAMP: 1, VAR: 1, SVG: 1, CANVAS: 1, VIDEO: 1, AUDIO: 1,
    IFRAME: 1, OBJECT: 1, EMBED: 1, H1: 1
  };

  /* 계산 결과·폼 출력처럼 앱이 동적으로 채우는 자리(정적 설명 문구가 아닌 곳) */
  var DYNAMIC_IDS = [
    'out', 'board', 'boardMini', 'boardNote', 'issues', 'issuesNote', 'err', 'unkNote', 'lock1',
    'pairCharts', 'pairNote', 'pairTitle', 'friction', 'frictionNote', 'scoreVal', 'scoreLine', 'scoreParts', 'scoreFill', 'sampleCta',
    'nameTable', 'cmpBox', 'cmpOut', 'ygCard', 'ygBars', 'ygMini', 'ygSummary', 'ygWhy', 'ygNote', 'hjBox', 'hjRows', 'hjHint', 'hjStat', 'checks',
    'lifeStages', 'lifeLead', 'lifeYong', 'lifeBridge',
    'bars', 'tease1', 'tease2',
    'memoPreview', 'memoDetails', 'clueSummary', 'ckStatus', 'ftChecklist', 'dobShow', 'timezoneInfo'
  ];
  var EXCLUDE_SEL = '[aria-live], [contenteditable="true"], .no-glossary, [data-no-glossary], ' +
    '.gl-term, .gl-backdrop, .gl-pop, footer, .m-cta, #mcta, [hidden]' +
    DYNAMIC_IDS.map(function (id) { return ', #' + id; }).join('');

  var DATA = null;
  var ENTRIES = [];          // 218 terms
  var BY_KO = {};            // ko → entry
  var BY_KEY = {};           // ko + aka → entry
  var MATCH_RE = null;
  var HANGUL_PREV = /[\uAC00-\uD7A3]$/;
  var GUARD_RE = {};         // ko → RegExp (guardNext)
  var PREV_RE = {};          // ko → RegExp (guardPrev)
  var linkedCount = 0;

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* ── 데이터 준비 ────────────────────────────────────────────────────── */
  function prepare(data) {
    DATA = data;
    ENTRIES = (data && data.terms) || [];
    var keys = [];
    ENTRIES.forEach(function (e) {
      BY_KO[e.ko] = e;
      if (e.guardNext) {
        try { GUARD_RE[e.ko] = new RegExp(e.guardNext); } catch (_) {}
      }
      if (e.guardPrev) {
        try { PREV_RE[e.ko] = new RegExp(e.guardPrev); } catch (_) {}
      }
      if (e.link === false) return; // 목·화·토·금·수·합·충·형·파·해·운·도식 등 흔한 한 글자는 자동 밑줄 제외
      var ks = [e.ko].concat(e.aka || []);
      ks.forEach(function (k) {
        if (!k || BY_KEY[k]) return;
        BY_KEY[k] = e;
        keys.push(k);
      });
    });
    keys.sort(function (a, b) { return b.length - a.length || a.localeCompare(b); });
    MATCH_RE = new RegExp(keys.map(escapeRe).join('|'), 'g');
  }

  function guardOk(entry, tail) {
    var g = GUARD_RE[entry.ko];
    if (!g) return true;
    return !g.test(tail);
  }

  /* ── 구역(scope): 같은 용어는 구역 안 첫 등장 1회만 ─────────────────── */
  function scopeOf(el) {
    var s = el.closest('section, article, header');
    if (!s) return el.closest('main') || document.body;
    var top = s;
    var p = s.parentElement;
    while (p && p !== document.body && p.nodeName !== 'MAIN') {
      if (p.nodeName === 'SECTION' || p.nodeName === 'ARTICLE' || p.nodeName === 'HEADER') top = p;
      p = p.parentElement;
    }
    return top;
  }

  function isRendered(el) {
    if (el.getClientRects().length) return true;
    // 접힌 <details> 안의 FAQ 답변은 펼쳤을 때 보이므로 링크를 걸어 둔다.
    return !!el.closest('details:not([open])');
  }

  /* ── 스캔 & 밑줄 감싸기 ─────────────────────────────────────────────── */
  function scan() {
    if (!MATCH_RE) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var jobs = [];
    var seenByScope = new Map();
    var node;
    while ((node = walker.nextNode())) {
      var text = node.nodeValue;
      if (!text || !/\S/.test(text)) continue;
      var parent = node.parentElement;
      if (!parent) continue;
      if (EXCLUDE_TAGS[parent.nodeName]) continue;
      if (parent.closest(EXCLUDE_SEL)) continue;
      if (!isRendered(parent)) continue;

      var matches = [];
      MATCH_RE.lastIndex = 0;
      var m;
      while ((m = MATCH_RE.exec(text)) !== null) {
        var key = m[0];
        var entry = BY_KEY[key];
        if (!entry) continue;
        if (entry.guardNext && !guardOk(entry, text.slice(m.index + key.length))) continue;
        // 앞 글자에 붙어 있는 더 긴 낱말(예: 만세력·음령오행·움직일지·정해지지·대세월운) 안의 부분 일치는 제외
        if (m.index > 0 && HANGUL_PREV.test(text.charAt(m.index - 1))) continue;
        if (/^[0-9]/.test(key) && m.index > 0 && /[0-9]/.test(text.charAt(m.index - 1))) continue;
        if (entry.guardPrev) {
          var pr = PREV_RE[entry.ko];
          if (pr && pr.test(text.slice(0, m.index))) continue;
        }
        matches.push({ index: m.index, length: key.length, entry: entry });
        if (m.index === MATCH_RE.lastIndex) MATCH_RE.lastIndex++; // 안전장치
      }
      if (!matches.length) continue;

      var scope = scopeOf(parent);
      var seen = seenByScope.get(scope);
      if (!seen) { seen = new Set(); seenByScope.set(scope, seen); }
      var kept = [];
      matches.forEach(function (mm) {
        if (seen.has(mm.entry.ko)) return; // 구역 내 첫 등장만
        seen.add(mm.entry.ko);
        kept.push(mm);
      });
      if (!kept.length) continue;
      jobs.push({ node: node, text: text, matches: kept });
    }

    jobs.forEach(function (job) {
      var text = job.text, last = 0;
      var frag = document.createDocumentFragment();
      job.matches.forEach(function (mm) {
        if (mm.index > last) frag.appendChild(document.createTextNode(text.slice(last, mm.index)));
        // 페이지 CSS(.trust-item span, .seg span 등)의 'span' 선택자에 걸리지 않도록 커스텀 태그를 쓴다.
        var sp = document.createElement('gl-t');
        sp.className = 'gl-term';
        sp.setAttribute('role', 'button');
        sp.setAttribute('tabindex', '0');
        sp.setAttribute('data-gl', mm.entry.ko);
        sp.setAttribute('aria-haspopup', 'dialog');
        sp.setAttribute('aria-expanded', 'false');
        sp.setAttribute('aria-label', mm.entry.ko + (mm.entry.hanja ? ' ' + mm.entry.hanja : '') + ' 용어 설명 보기');
        sp.textContent = text.substr(mm.index, mm.length);
        frag.appendChild(sp);
        last = mm.index + mm.length;
        linkedCount++;
      });
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (job.node.parentNode) job.node.parentNode.replaceChild(frag, job.node);
    });

    document.documentElement.setAttribute('data-glossary-linked', String(linkedCount));
    try {
      document.dispatchEvent(new CustomEvent('fimglossary:ready', { detail: { count: ENTRIES.length, linked: linkedCount } }));
    } catch (_) {}
  }

  /* ── 팝업 UI ────────────────────────────────────────────────────────── */
  var H = null; // { backdrop, pop, ko, hanja, en, cat, brief, aka, more }
  var state = { open: false, termEl: null, entry: null };
  var raf = null;

  function buildPopup() {
    var bd = document.createElement('div');
    bd.className = 'gl-backdrop';
    bd.setAttribute('aria-hidden', 'true');

    var pop = document.createElement('div');
    pop.className = 'gl-pop';
    pop.id = 'glPop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'true');
    pop.setAttribute('aria-labelledby', 'glPopTitle');
    pop.setAttribute('aria-hidden', 'true');
    pop.setAttribute('tabindex', '-1');
    pop.innerHTML =
      '<div class="gl-grip" aria-hidden="true"></div>' +
      '<button type="button" class="gl-x" aria-label="용어 설명 닫기">×</button>' +
      '<div class="gl-head">' +
        '<div class="gl-title-row"><h2 class="gl-ko" id="glPopTitle"></h2><span class="gl-hanja"></span></div>' +
        '<div class="gl-sub"><span class="gl-en"></span><span class="gl-cat"></span></div>' +
      '</div>' +
      '<div class="gl-body"><p class="gl-brief"></p><p class="gl-aka"></p></div>' +
      '<div class="gl-foot">' +
        '<a class="gl-more" href="' + GLOSSARY_URL + '">전체 용어사전 보기 →</a>' +
        '<button type="button" class="gl-close">닫기</button>' +
      '</div>';

    document.body.appendChild(bd);
    document.body.appendChild(pop);

    H = {
      backdrop: bd,
      pop: pop,
      ko: pop.querySelector('.gl-ko'),
      hanja: pop.querySelector('.gl-hanja'),
      en: pop.querySelector('.gl-en'),
      cat: pop.querySelector('.gl-cat'),
      brief: pop.querySelector('.gl-brief'),
      aka: pop.querySelector('.gl-aka'),
      more: pop.querySelector('.gl-more'),
      close: pop.querySelector('.gl-close'),
      x: pop.querySelector('.gl-x')
    };
  }

  function fill(entry) {
    H.ko.textContent = entry.ko;
    if (entry.hanja) { H.hanja.textContent = entry.hanja; H.hanja.hidden = false; } else { H.hanja.textContent = ''; H.hanja.hidden = true; }
    if (entry.en) { H.en.textContent = entry.en; H.en.hidden = false; } else { H.en.textContent = ''; H.en.hidden = true; }
    if (entry.cat) { H.cat.textContent = entry.cat; H.cat.hidden = false; } else { H.cat.textContent = ''; H.cat.hidden = true; }
    H.brief.textContent = entry.brief || entry.desc || '';
    if (entry.aka && entry.aka.length) {
      H.aka.hidden = false;
      H.aka.textContent = '';
      var b = document.createElement('b');
      b.textContent = '다른 이름';
      H.aka.appendChild(b);
      H.aka.appendChild(document.createTextNode(' · ' + entry.aka.join(' · ')));
    } else {
      H.aka.hidden = true;
      H.aka.textContent = '';
    }
    H.more.setAttribute('href', GLOSSARY_URL);
    H.pop.setAttribute('data-term', entry.ko);
  }

  function isMobile() {
    return window.matchMedia(MOBILE_MQ).matches;
  }

  function position() {
    if (!state.open || !H) return;
    var pop = H.pop;
    if (isMobile()) {
      pop.style.left = '';
      pop.style.top = '';
      pop.style.transformOrigin = '';
      return;
    }
    var el = state.termEl;
    if (!el || !document.contains(el)) { closePop(false); return; }
    var r = el.getBoundingClientRect();
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var vh = window.innerHeight;
    if (r.bottom < 0 || r.top > vh) { closePop(false); return; }
    var pw = pop.offsetWidth || 360;
    var ph = pop.offsetHeight || 220;
    var gap = 10, edge = 12;
    var left = r.left + r.width / 2 - pw / 2;
    left = Math.max(edge, Math.min(left, vw - pw - edge));
    var top;
    if (vh - r.bottom >= ph + gap + edge) top = r.bottom + gap;
    else if (r.top >= ph + gap + edge) top = r.top - gap - ph;
    else top = Math.max(edge, Math.min(r.bottom + gap, vh - ph - edge));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    var ox = r.left + r.width / 2 - left;
    ox = Math.max(0, Math.min(pw, Math.round(ox)));
    pop.style.transformOrigin = ox + 'px ' + (top >= r.bottom ? '0%' : '100%');
  }

  function openTerm(termEl) {
    if (!H) buildPopup();
    var ko = termEl.getAttribute('data-gl');
    var entry = BY_KO[ko];
    if (!entry) return;
    if (state.termEl && state.termEl !== termEl) state.termEl.setAttribute('aria-expanded', 'false');
    fill(entry);
    state.open = true;
    state.termEl = termEl;
    state.entry = entry;
    termEl.setAttribute('aria-expanded', 'true');
    H.backdrop.classList.add('gl-open');
    H.pop.classList.add('gl-open');
    H.backdrop.setAttribute('aria-hidden', 'false');
    H.pop.setAttribute('aria-hidden', 'false');
    position();
    try { H.pop.focus({ preventScroll: true }); } catch (_) { H.pop.focus(); }
  }

  function closePop(restoreFocus) {
    if (!state.open || !H) return;
    H.backdrop.classList.remove('gl-open');
    H.pop.classList.remove('gl-open');
    H.backdrop.setAttribute('aria-hidden', 'true');
    H.pop.setAttribute('aria-hidden', 'true');
    if (state.termEl) state.termEl.setAttribute('aria-expanded', 'false');
    state.open = false;
    var t = state.termEl;
    state.termEl = null;
    state.entry = null;
    if (restoreFocus && t && document.contains(t)) {
      try { t.focus({ preventScroll: true }); } catch (_) { t.focus(); }
    }
  }

  function onScrollResize() {
    if (!state.open) return;
    if (raf) return;
    raf = window.requestAnimationFrame(function () { raf = null; position(); });
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var target = e.target;
      var term = target && target.closest ? target.closest('.gl-term') : null;
      if (term) {
        e.preventDefault();
        e.stopPropagation();
        openTerm(term);
        return;
      }
      if (!state.open || !H) return;
      if (target === H.backdrop || (target && target.closest && target.closest('.gl-x, .gl-close'))) {
        e.preventDefault();
        e.stopPropagation();
        closePop(true);
      }
    }, true);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (state.open) { e.preventDefault(); closePop(true); }
        return;
      }
      var t = e.target;
      if (t && t.classList && t.classList.contains('gl-term') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar')) {
        e.preventDefault();
        openTerm(t);
      }
    }, true);

    window.addEventListener('scroll', onScrollResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollResize);
  }

  /* ── 시작 ───────────────────────────────────────────────────────────── */
  function start(data) {
    prepare(data);
    if (document.body) scan();
    bindEvents();
    window.FIMGlossary = {
      count: ENTRIES.length,
      linked: function () { return linkedCount; },
      open: function (ko) {
        var es = document.querySelectorAll('.gl-term');
        for (var i = 0; i < es.length; i++) { if (es[i].getAttribute('data-gl') === ko) { openTerm(es[i]); return true; } }
        return false;
      },
      openTerm: openTerm,
      close: closePop,
      lookup: function (ko) { return BY_KO[ko] || null; }
    };
  }

  function boot() {
    if (!('fetch' in window)) return;
    fetch(DATA_URL, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(start)
      .catch(function (err) {
        if (window.console && console.warn) console.warn('[FIM glossary] 용어사전 데이터를 불러오지 못했습니다.', err);
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
