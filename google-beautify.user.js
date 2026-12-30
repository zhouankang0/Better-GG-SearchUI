// ==UserScript==
// @name         Google 搜索结果美化
// @namespace    minis.google-beautify
// @version      2.0
// @description  标题遇逗号或连字符截断；单行显示、摘要三行
// @match        *://*.google.com/search*
// @match        *://*.google.com.hk/search*
// @match        *://*.google.com.tw/search*
// @match        *://*.google.com.sg/search*
// @match        *://*.google.co.jp/search*
// @match        *://*.google.co.kr/search*
// @match        *://*.google.co.uk/search*
// @match        *://*.google.com.au/search*
// @match        *://*.google.ca/search*
// @match        *://*.google.de/search*
// @match        *://*.google.fr/search*
// @match        *://*.google.co.in/search*
// @include      *://*google*/search*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  var CSS = [
    'div.MjjYud.gbs-card {',
    '  background: #fff !important;',
    '  border-radius: 18px !important;',
    '  margin: 8px 10px !important;',
    '  border: 1px solid rgba(60,64,67,.12) !important;',
    '  box-shadow: 0 1px 2px rgba(60,64,67,.07), 0 4px 16px rgba(60,64,67,.08) !important;',
    '  overflow: hidden !important;',
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  div.MjjYud.gbs-card {',
    '    background: #202124 !important;',
    '    border-color: rgba(255,255,255,.12) !important;',
    '    box-shadow: 0 1px 2px rgba(0,0,0,.5), 0 4px 16px rgba(0,0,0,.4) !important;',
    '  }',
    '}',
    /* 网页预览摘要最多显示三行 */
    'div.MjjYud.gbs-card .VwiC3b {',
    '  display: -webkit-box !important;',
    '  -webkit-box-orient: vertical !important;',
    '  -webkit-line-clamp: 3 !important;',
    '  overflow: hidden !important;',
    '}',
    /* 去掉内层白底块自带的 1px 描边（卡片底部那条线） */
    'div.MjjYud.gbs-card .Ww4FFb { box-shadow: none !important; background: transparent !important; }',
    /* 标题挪到网站 logo 右侧：logo 左列，标题右上，站点名/网址右下 */
    '.gbs-row {',
    '  display: grid !important;',
    '  grid-template-columns: 28px minmax(0, 1fr) !important;',
    '  column-gap: 10px !important;',
    '  row-gap: 2px !important;',
    '  align-items: center !important;',
    '}',
    '.gbs-row > .gbs-logo { grid-column: 1 !important; grid-row: 1 / span 2 !important; align-self: center !important; }',
    '.gbs-row > .gbs-title { grid-column: 2 !important; grid-row: 1 !important; min-width: 0 !important; }',
    '.gbs-row > .gbs-site {',
    '  grid-column: 2 !important;',
    '  grid-row: 2 !important;',
    '  flex-direction: row !important;',
    '  align-items: baseline !important;',
    '  column-gap: 6px !important;',
    '}',
    '.gbs-row > :not(.gbs-logo):not(.gbs-title):not(.gbs-site) { display: none !important; }',
    '.gbs-title [role="heading"] { display: block !important; max-width: 100% !important; overflow: hidden !important; text-overflow: ellipsis !important; white-space: nowrap !important; font-size: 18px !important; line-height: 1.35 !important; font-weight: 500 !important; }',
    '.gbs-hide { display: none !important; }'
  ].join('\n');

  function addCSS() {
    if (!document.documentElement || document.getElementById('gbs-style')) return;
    var s = document.createElement('style');
    s.id = 'gbs-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  // 判断一个结果块是不是 AI 概览
  function isAI(el) {
    // “用户还问了”整块里可能嵌着小号 AI 概览，不能误删
    if (el.querySelector('.related-question-pair')) return false;
    if (el.querySelector('[data-dvz-sf="aio"], [data-aioc], #eKIzJc, .M8OgIe')) return true;
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    return /^(AI\s*(概览|概覽|Overview|概要))/i.test(t);
  }

  // 广告 / 赞助商结果
  function isAd(el) {
    if (el.querySelector('[data-text-ad], [data-ad]')) return true;
    var t = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    return /^(赞助商搜索结果|赞助商链接|赞助商|广告|Sponsored results|Sponsored|Ads?)\s/i.test(t);
  }

  // 严格白名单：必须有 Google 普通结果标题、可见摘要，且标题链接指向外部网页。
  // 仅有摘要/标题的推荐卡（视频、图片、商家、相关问题等）不再作为网页结果放行。
  function isWebResult(el) {
    var title = el.querySelector('a.UBFage [role="heading"][aria-level="3"]');
    if (!title) title = el.querySelector('a h3');
    if (!title) title = el.querySelector('a[role="heading"][aria-level="3"]');
    if (!title) return false;

    var link = title.closest('a');
    if (!link) return false;
    var href = link.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href)) return false;

    // Google 自身跳转链接可能包装外站地址，允许 /url?q=... 形式。
    var target = href;
    try {
      var parsed = new URL(href, location.href);
      if (/^\/url$/.test(parsed.pathname)) target = parsed.searchParams.get('q') || parsed.searchParams.get('url') || '';
      else target = parsed.href;
      if (!/^https?:\/\//i.test(target)) return false;
      var host = new URL(target, location.href).hostname.toLowerCase();
      // 排除 Google 自家跳转页和所有 Google 子域；转义只需一个反斜杠。
      if (host === location.hostname.toLowerCase() || /(^|\.)google\./i.test(host)) return false;
    } catch (e) { return false; }

    var snips = el.querySelectorAll('.VwiC3b');
    for (var i = 0; i < snips.length; i++) {
      if (snips[i].getClientRects().length && (snips[i].innerText || snips[i].textContent || '').trim()) return true;
    }
    return false;
  }

  // 去掉“用户还搜索了 / 相关搜索”
  function hideRelated() {
    var bres = document.querySelector('#botstuff #bres');
    if (bres) bres.classList.add('gbs-hide');
    var boxes = document.querySelectorAll('#botstuff .related-searches, #botstuff g-section-with-header');
    for (var i = 0; i < boxes.length; i++) {
      if (/相关搜索|相關搜尋|用户还搜索了|其他人还搜索了|Related searches|People also search for/i.test(boxes[i].textContent || '')) {
        boxes[i].classList.add('gbs-hide');
      }
    }
    var heads = document.querySelectorAll('#botstuff [role="heading"], #botstuff h2, #botstuff h3');
    for (var j = 0; j < heads.length; j++) {
      if (!heads[j].getClientRects().length) continue;
      var t = (heads[j].textContent || '').trim();
      if (/^(用户还搜索了|其他人还搜索了|相关搜索|相關搜尋|Related searches|People also search for)$/i.test(t)) {
        var box = heads[j].closest('#bres, .related-searches, div.MjjYud, section');
        if (box && box.id !== 'botstuff' && !box.querySelector('#rso') && !box.querySelector('#botstuff')) {
          box.classList.add('gbs-hide');
        }
      }
    }
  }

  // 在中文/英文逗号或连字符处截断标题，保留前半段。
  function truncateTitle(card) {
    var title = card.querySelector('a.UBFage [role="heading"][aria-level="3"], a h3, a[role="heading"][aria-level="3"]');
    if (!title || title.hasAttribute('data-gbs-original-title')) return;
    var text = (title.innerText || title.textContent || '').replace(/\s+/g, ' ').trim();
    var cut = text.search(/[，,\-‐‑‒–—―]/);
    if (cut < 0) return;
    var shortened = text.slice(0, cut).trim();
    if (!shortened) return;
    title.setAttribute('data-gbs-original-title', text);
    title.textContent = shortened;
  }

  // 把标题挪到 favicon 右侧（新移动版结果卡片布局）
  function relayout(card) {
    if (card.querySelector('.gbs-row')) return;
    var title = card.querySelector('[role="heading"][aria-level="3"]');
    if (!title) return;
    var titleBlock = title.parentElement;
    var col = titleBlock && titleBlock.parentElement;
    if (!col) return;
    // favicon：卡片里第一个小尺寸图片
    var img = null;
    var imgs = card.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var r = imgs[i].getBoundingClientRect();
      if (r.width > 0 && r.width <= 40 && r.height <= 40) { img = imgs[i]; break; }
    }
    if (!img) return;
    // 找 logo 所在的 flex 行：取 col 内最外层的那个 flex 容器
    var row = null;
    var n = img.parentElement;
    while (n && n !== col && col.contains(n)) {
      var d = getComputedStyle(n).display;
      if (d === 'flex' || d === 'inline-flex') row = n;
      n = n.parentElement;
    }
    if (!row || row.contains(titleBlock) || titleBlock.contains(row)) return;
    var logoBox = img;
    while (logoBox.parentElement && logoBox.parentElement !== row) logoBox = logoBox.parentElement;
    if (logoBox.parentElement !== row) return;
    var site = null;
    var kids = row.children;
    for (var j = 0; j < kids.length; j++) {
      if (kids[j] !== logoBox && (kids[j].textContent || '').trim()) { site = kids[j]; break; }
    }
    row.appendChild(titleBlock);
    row.classList.add('gbs-row');
    logoBox.classList.add('gbs-logo');
    titleBlock.classList.add('gbs-title');
    if (site) site.classList.add('gbs-site');
  }

  function mark() {
    // 结果可能在 #rso 里，也可能在点“更多搜索结果”后追加进 #botstuff，所以全页找
    var cards = document.querySelectorAll('div.MjjYud');
    for (var i = 0; i < cards.length; i++) {
      var el = cards[i];
      // 跳过嵌套在其它 MjjYud 里的
      if (el.parentElement && el.parentElement.closest && el.parentElement.closest('div.MjjYud')) continue;
      // 空占位块先不动，等它填了内容再判定（Google 会复用它们放加载更多来的结果）
      if (el.offsetHeight < 5 && !(el.innerText || '').trim()) continue;
      if (isAI(el) || isAd(el) || !isWebResult(el)) {
        el.classList.remove('gbs-card');
        el.classList.add('gbs-hide');
        continue;
      }
      // Google 会复用先前的占位/隐藏节点装入新结果；识别为网页时必须撤销旧隐藏状态。
      el.classList.remove('gbs-hide');
      if (!el.classList.contains('gbs-card') && el.offsetHeight > 40) el.classList.add('gbs-card');
      if (el.classList.contains('gbs-card')) {
        truncateTitle(el);
        relayout(el);
      }
    }
    hideRelated();
  }

  var timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = null; mark(); }, 120);
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    addCSS();
    mark();
    setTimeout(mark, 300);
    setTimeout(mark, 1000);
    setTimeout(mark, 2500);
    try {
      new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
    document.addEventListener('input', schedule, true);
    window.addEventListener('popstate', schedule);
    window.addEventListener('pageshow', schedule);
  }

  try { addCSS(); } catch (e) {}
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }
  if (document.documentElement) start();
})();
