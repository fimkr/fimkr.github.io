/* ==========================================================================
   FIM 고객 노출 금지어 정리 (표시 전용 · 2026-12-31)
   - 화면과 인쇄용 PDF 시트(#ftPdfSheet) 안의 '텍스트 노드'만 치환합니다.
   - JS 변수·객체 키·주석·속성은 건드리지 않습니다(계산·로직 영향 0).
   - 무료 진단·이름·궁합·태어난 시간 찾기의 결과 문장은 스크립트가 나중에
     그리므로, MutationObserver로 새로 붙는 텍스트에도 같은 규칙을 적용합니다.
   - 원국(ㄱ받침) → 타고난 네 기둥(ㅇ받침): 같은 조사(은/이/을/과/으로)가 그대로 맞습니다.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__fimPlainWords) return;
  window.__fimPlainWords = true;

  var RE = /원국|일진|1순위|2순위|3순위|1·2순위|2·3순위|1\s*~\s*2순위|1\s*~\s*3순위/;

  function fix(t) {
    if (!t || !RE.test(t)) return t;
    var s = String(t);

    /* ── 원국 → 타고난 네 기둥 / 타고난 세 기둥 ── */
    s = s.replace(/원국\s*\(\s*原局[^)]*여섯 글자\)\s*3주/g, '타고난 세 기둥 3주');
    s = s.replace(/원국\s*\(\s*原局[^)]*\)/g, '타고난 네 기둥');
    s = s.replace(/원국\s*4주/g, '타고난 네 기둥');
    s = s.replace(/원국\s*3주/g, '타고난 세 기둥');
    s = s.replace(/원국/g, '타고난 네 기둥');

    /* ── 일진 → 하루 기운 ── */
    s = s.replace(/일진/g, '하루 기운');

    /* ── 순위 표현 → 1위·2위·3위 ── */
    s = s.replace(/1\s*·\s*2순위/g, '1·2위');
    s = s.replace(/2\s*·\s*3순위/g, '2·3위');
    s = s.replace(/1\s*~\s*2순위/g, '상위 1~2위');
    s = s.replace(/1\s*~\s*3순위/g, '상위 3일');
    s = s.replace(/1순위/g, '1위');
    s = s.replace(/2순위/g, '2위');
    s = s.replace(/3순위/g, '3위');

    return s;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, OPTION: 1, TEMPLATE: 1, TITLE: 1 };

  function fixNode(node) {
    var v = node.nodeValue;
    if (!v || !RE.test(v)) return;
    var nv = fix(v);
    if (nv !== v) node.nodeValue = nv;
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1 && (SKIP[root.nodeName] || root.isContentEditable)) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        while (p && p.nodeType === 1) {
          if (SKIP[p.nodeName] || p.isContentEditable) return NodeFilter.FILTER_REJECT;
          p = p.parentNode;
        }
        return (n.nodeValue && RE.test(n.nodeValue)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var n;
    while ((n = walker.nextNode())) fixNode(n);
  }

  function start() {
    scan(document.body);
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') {
          fixNode(m.target);
        } else if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) scan(m.addedNodes[j]);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
