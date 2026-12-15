/* ============================================================================
 * TMA Evidence Workbench Controller — via54Lab OS v6.0
 * ============================================================================ */
(function () {
  'use strict';

  var DATA = Array.isArray(window.TMA_DATASET) ? window.TMA_DATASET.slice() : [];
  if (!DATA.length) return;

  // Precompute MD5 occurrences & language classification
  var md5Map = Object.create(null);
  DATA.forEach(function (row) {
    if (!md5Map[row.md5]) md5Map[row.md5] = [];
    md5Map[row.md5].push(row);
  });

  var HAS_CJK = /[\u4e00-\u9fff]/;
  DATA.forEach(function (row) {
    row.isZh = HAS_CJK.test(row.citation);
    row.md5Count = md5Map[row.md5].length;
    row.md5Peers = md5Map[row.md5].map(function (r) { return r.pn; });
  });

  var ALL_SLIDES = Array.from(new Set(DATA.map(function (r) { return r.slide; })))
    .sort(function (a, b) { return a - b; });

  var state = {
    search: '',
    category: 'all',      // all | zh | en | reused | long
    slide: 'all',         // 'all' | number string
    md5Filter: '',        // '' | md5 hash
    sortKey: 'default',   // default | pn | slide | refIndex | citation | pdfKb | highlighted | md5 | pages
    sortDir: 'asc',       // asc | desc
    viewMode: 'all',      // all | table | analytics
    mobileLayout: 'cards',// cards | scroll
    selectedIds: [],      // array of row.id
    inspectedId: null     // single row inspection when drawer opened via row
  };

  // DOM References
  var elSearch = document.getElementById('tmaSearch');
  var elSearchClear = document.getElementById('tmaSearchClear');
  var elSlideSelect = document.getElementById('tmaSlideSelect');
  var elTbody = document.getElementById('tmaTableBody');
  var elTableWrap = document.getElementById('tmaTableWrap');
  var elTableCard = document.getElementById('tmaTableCard');
  var elAnalyticsSection = document.getElementById('tmaAnalyticsSection');
  var elEmptyState = document.getElementById('tmaEmptyState');
  var elActiveFilters = document.getElementById('tmaActiveFilters');
  var elBarChart = document.getElementById('tmaSlideChart');
  var elBreakdown = document.getElementById('tmaBreakdownList');
  var elTableSummary = document.getElementById('tmaTableSummary');
  var elCompareCount = document.getElementById('tmaCompareCount');
  var elOpenCompareBtn = document.getElementById('tmaOpenCompare');
  var elSelectAllVisible = document.getElementById('tmaSelectAllVisible');
  var elExportFilteredBtn = document.getElementById('tmaExportFilteredCsv');

  // Drawer DOM
  var elDrawerBackdrop = document.getElementById('tmaDrawerBackdrop');
  var elDrawerClose = document.getElementById('tmaDrawerClose');
  var elDrawerTitle = document.getElementById('tmaDrawerTitle');
  var elDrawerSubtitle = document.getElementById('tmaDrawerSubtitle');
  var elDrawerBody = document.getElementById('tmaDrawerBody');
  var elDrawerClearCompare = document.getElementById('tmaDrawerClearCompare');
  var elDrawerExportCompare = document.getElementById('tmaDrawerExportCompare');

  var elToast = document.getElementById('tmaToast');
  var toastTimer = null;

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      elToast.classList.remove('is-visible');
    }, 2200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatSizeMB(totalKb) {
    return (totalKb / 1024).toFixed(1) + ' MB';
  }

  /* --------------------------------------------------------------------------
   * Theme Management (localStorage['via54_theme'], Light default)
   * -------------------------------------------------------------------------- */
  function applyTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('via54_theme', next);
    } catch (err) {
      // Ignore storage quota / privacy mode errors
    }
    document.querySelectorAll('[data-theme-btn]').forEach(function (btn) {
      var active = btn.getAttribute('data-theme-btn') === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function initThemeControls() {
    var current = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(current);
    document.querySelectorAll('[data-theme-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyTheme(btn.getAttribute('data-theme-btn'));
      });
    });
  }

  /* --------------------------------------------------------------------------
   * Filtering & Sorting
   * -------------------------------------------------------------------------- */
  function getFilteredRows() {
    var q = state.search.trim().toLowerCase();
    var filtered = DATA.filter(function (row) {
      if (state.category === 'zh' && !row.isZh) return false;
      if (state.category === 'en' && row.isZh) return false;
      if (state.category === 'reused' && row.md5Count < 2) return false;
      if (state.category === 'long' && row.pages < 15) return false;
      if (state.slide !== 'all' && String(row.slide) !== String(state.slide)) return false;
      if (state.md5Filter && row.md5 !== state.md5Filter) return false;
      if (q) {
        var hay = (
          row.pn + ' ' +
          row.slide + ' ' +
          'p' + row.slide + ' ' +
          row.refIndex + ' ' +
          row.citation + ' ' +
          row.pdfSize + ' ' +
          row.md5 + ' ' +
          row.pages
        ).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    if (state.sortKey !== 'default') {
      var key = state.sortKey;
      var mul = state.sortDir === 'desc' ? -1 : 1;
      filtered.sort(function (a, b) {
        var cmp = 0;
        if (key === 'pn') {
          cmp = a.slide - b.slide || a.refIndex - b.refIndex;
        } else if (key === 'slide' || key === 'refIndex' || key === 'pdfKb' || key === 'pages') {
          cmp = a[key] - b[key];
        } else {
          cmp = String(a[key]).localeCompare(String(b[key]), 'zh-Hans-CN');
        }
        return cmp !== 0 ? cmp * mul : (a.id - b.id);
      });
    }
    return filtered;
  }

  /* --------------------------------------------------------------------------
   * KPI Metrics & Analytics Rendering
   * -------------------------------------------------------------------------- */
  function updateKpis(rows) {
    var count = rows.length;
    var slides = new Set(rows.map(function (r) { return r.slide; }));
    var uniqueMd5 = new Set(rows.map(function (r) { return r.md5; }));
    var totalPages = rows.reduce(function (acc, r) { return acc + r.pages; }, 0);
    var totalKb = rows.reduce(function (acc, r) { return acc + r.pdfKb; }, 0);
    var highlightedCount = rows.filter(function (r) { return r.highlighted === '✅'; }).length;
    var highlightPct = count ? Math.round((highlightedCount / count) * 100) : 0;
    var avgPages = count ? (totalPages / count).toFixed(1) : '0.0';
    var avgKb = count ? Math.round(totalKb / count) : 0;

    setText('kpiMatched', String(count));
    setText('kpiMatchedSub', '/ ' + DATA.length + ' 行');
    setText('kpiSlides', String(slides.size));
    setText('kpiSlidesSub', count ? ('P' + Math.min.apply(null, Array.from(slides)) + '–P' + Math.max.apply(null, Array.from(slides))) : '无匹配');
    setText('kpiUniqueMd5', String(uniqueMd5.size));
    setText('kpiUniqueMd5Sub', '复用 ' + (count - uniqueMd5.size) + ' 次');
    setText('kpiPages', totalPages.toLocaleString('en-US'));
    setText('kpiPagesSub', '均 ' + avgPages + ' 页/篇');
    setText('kpiVolume', formatSizeMB(totalKb));
    setText('kpiVolumeSub', '均 ' + avgKb + ' KB · ' + highlightPct + '% ✅');
  }

  function setText(id, val) {
    var el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function renderSlideChart(filteredRows) {
    if (!elBarChart) return;
    var totalBySlide = Object.create(null);
    var matchBySlide = Object.create(null);
    ALL_SLIDES.forEach(function (s) {
      totalBySlide[s] = 0;
      matchBySlide[s] = 0;
    });
    DATA.forEach(function (r) { totalBySlide[r.slide] += 1; });
    filteredRows.forEach(function (r) { matchBySlide[r.slide] += 1; });

    var maxCount = Math.max.apply(null, ALL_SLIDES.map(function (s) { return totalBySlide[s]; })) || 1;
    var html = ALL_SLIDES.map(function (slide) {
      var total = totalBySlide[slide];
      var matched = matchBySlide[slide];
      var pct = Math.max(8, Math.round((matched / maxCount) * 100));
      var isSelected = String(state.slide) === String(slide);
      var isDimmed = matched === 0;
      var cls = 'tma-bar-col' + (isSelected ? ' is-selected' : '') + (isDimmed ? ' is-dimmed' : '');
      return (
        '<button type="button" class="' + cls + '" data-chart-slide="' + slide + '" ' +
        'title="P' + slide + '：匹配 ' + matched + ' / 总计 ' + total + ' 篇（点击筛选）" ' +
        'aria-pressed="' + (isSelected ? 'true' : 'false') + '">' +
        '<span class="tma-bar-count">' + matched + '</span>' +
        '<span class="tma-bar-track"><span class="tma-bar-fill" style="height:' + pct + '%"></span></span>' +
        '<span class="tma-bar-label">P' + slide + '</span>' +
        '</button>'
      );
    }).join('');
    elBarChart.innerHTML = html;

    elBarChart.querySelectorAll('[data-chart-slide]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var s = btn.getAttribute('data-chart-slide');
        state.slide = String(state.slide) === String(s) ? 'all' : s;
        if (elSlideSelect) elSlideSelect.value = state.slide;
        renderAll();
      });
    });
  }

  function renderBreakdown(rows) {
    if (!elBreakdown) return;
    var n = rows.length || 1;
    var zh = rows.filter(function (r) { return r.isZh; }).length;
    var en = rows.length - zh;
    var reused = rows.filter(function (r) { return r.md5Count > 1; }).length;
    var longDocs = rows.filter(function (r) { return r.pages >= 15; }).length;

    var items = [
      { label: '英文国际文献 (EN)', count: en, pct: rows.length ? Math.round((en / n) * 100) : 0, cls: '' },
      { label: '中文共识与期刊 (ZH)', count: zh, pct: rows.length ? Math.round((zh / n) * 100) : 0, cls: 'tma-progress-fill--green' },
      { label: '跨页复用 PDF (MD5 重复)', count: reused, pct: rows.length ? Math.round((reused / n) * 100) : 0, cls: 'tma-progress-fill--purple' },
      { label: '长篇深度综述 (≥15 页)', count: longDocs, pct: rows.length ? Math.round((longDocs / n) * 100) : 0, cls: 'tma-progress-fill--amber' }
    ];

    elBreakdown.innerHTML = items.map(function (item) {
      return (
        '<div class="tma-metric-row">' +
        '<div class="tma-metric-meta"><span>' + item.label + '</span><span>' + item.count + ' 篇 (' + item.pct + '%)</span></div>' +
        '<div class="tma-progress-track"><div class="tma-progress-fill ' + item.cls + '" style="width:' + item.pct + '%"></div></div>' +
        '</div>'
      );
    }).join('');
  }

  /* --------------------------------------------------------------------------
   * Active Filter Chips & Controls Sync
   * -------------------------------------------------------------------------- */
  function renderActiveFilterChips() {
    if (!elActiveFilters) return;
    var chips = [];
    if (state.search.trim()) {
      chips.push({ key: 'search', label: '搜索: “' + escapeHtml(state.search.trim()) + '”' });
    }
    if (state.category !== 'all') {
      var catNames = { zh: '仅中文文献', en: '仅英文文献', reused: '仅跨页复用 MD5', long: '仅长篇 ≥15页' };
      chips.push({ key: 'category', label: '分组: ' + catNames[state.category] });
    }
    if (state.slide !== 'all') {
      chips.push({ key: 'slide', label: '幻灯片: P' + escapeHtml(state.slide) });
    }
    if (state.md5Filter) {
      chips.push({ key: 'md5', label: 'MD5: ' + state.md5Filter.slice(0, 10) + '…' });
    }

    if (!chips.length) {
      elActiveFilters.innerHTML = '';
      elActiveFilters.classList.remove('is-visible');
      return;
    }

    elActiveFilters.innerHTML = chips.map(function (c) {
      return '<button type="button" class="tma-filter-chip" data-clear-chip="' + c.key + '">' + c.label + ' <span aria-hidden="true">×</span></button>';
    }).join('') + '<button type="button" class="v54-btn v54-btn-ghost v54-btn-pill" id="tmaResetInlineBtn" style="min-height:30px;padding:4px 12px;font-size:12px;">重置全部筛选</button>';

    elActiveFilters.classList.add('is-visible');

    elActiveFilters.querySelectorAll('[data-clear-chip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-clear-chip');
        if (key === 'search') {
          state.search = '';
          if (elSearch) elSearch.value = '';
        } else if (key === 'category') {
          state.category = 'all';
        } else if (key === 'slide') {
          state.slide = 'all';
          if (elSlideSelect) elSlideSelect.value = 'all';
        } else if (key === 'md5') {
          state.md5Filter = '';
        }
        renderAll();
      });
    });

    var resetInline = document.getElementById('tmaResetInlineBtn');
    if (resetInline) resetInline.addEventListener('click', resetAllFilters);
  }

  function resetAllFilters() {
    state.search = '';
    state.category = 'all';
    state.slide = 'all';
    state.md5Filter = '';
    state.sortKey = 'default';
    state.sortDir = 'asc';
    if (elSearch) elSearch.value = '';
    if (elSlideSelect) elSlideSelect.value = 'all';
    renderAll();
  }

  /* --------------------------------------------------------------------------
   * Table Rendering & Events
   * -------------------------------------------------------------------------- */
  function renderTable(rows) {
    if (!elTbody) return;
    if (!rows.length) {
      elTbody.innerHTML = '';
      if (elEmptyState) elEmptyState.classList.add('is-visible');
    } else {
      if (elEmptyState) elEmptyState.classList.remove('is-visible');
      var selectedSet = new Set(state.selectedIds);
      elTbody.innerHTML = rows.map(function (r) {
        var isChecked = selectedSet.has(r.id);
        var reuseBadge = r.md5Count > 1
          ? '<button type="button" class="v54-pill v54-pill-purple tma-reuse-btn" data-md5-filter="' + r.md5 + '" title="同一 PDF 在多个幻灯片复用（点击筛选全部 ' + r.md5Count + ' 处）">复用 ×' + r.md5Count + '</button>'
          : '';
        return (
          '<tr data-row-id="' + r.id + '"' + (isChecked ? ' class="is-compared"' : '') + '>' +
          '<td class="tma-col-select" data-label="对比">' +
            '<label class="tma-check-label" aria-label="选择 ' + escapeHtml(r.pn) + ' 加入对比">' +
              '<input type="checkbox" class="tma-checkbox" data-select-id="' + r.id + '"' + (isChecked ? ' checked' : '') + ' />' +
            '</label>' +
          '</td>' +
          '<td data-label="PN"><span class="v54-pill v54-pill-ink tma-pn-pill">' + escapeHtml(r.pn) + '</span></td>' +
          '<td data-label="幻灯片"><button type="button" class="v54-pill tma-slide-pill" data-filter-slide="' + r.slide + '" title="点击筛选 P' + r.slide + '">P' + r.slide + '</button></td>' +
          '<td class="tma-col-num" data-label="引用序号">' + r.refIndex + '</td>' +
          '<td class="tma-col-citation" data-col="citation" data-label="引用文献">' +
            '<button type="button" class="tma-citation-btn" data-inspect-id="' + r.id + '" title="点击在检验抽屉中查看详情">' + escapeHtml(r.citation) + '</button>' +
          '</td>' +
          '<td class="tma-col-num" data-label="PDF大小">' + escapeHtml(r.pdfSize) + '</td>' +
          '<td data-label="已Highlight"><span class="v54-pill v54-pill-green">✓ 已标黄</span></td>' +
          '<td data-label="MD5"><div class="tma-md5-cell">' +
            '<button type="button" class="tma-md5-code" data-copy-md5="' + r.md5 + '" title="点击复制完整 MD5: ' + r.md5 + '">' + r.md5.slice(0, 10) + '…</button>' +
            reuseBadge +
          '</div></td>' +
          '<td class="tma-col-num" data-label="页数">' + r.pages + ' 页</td>' +
          '<td data-label="操作"><div class="tma-row-actions">' +
            '<button type="button" class="tma-icon-btn" data-inspect-id="' + r.id + '">详情</button>' +
          '</div></td>' +
          '</tr>'
        );
      }).join('');
    }

    if (elTableSummary) {
      elTableSummary.textContent = '显示 ' + rows.length + ' / ' + DATA.length + ' 条引文记录' +
        (state.sortKey !== 'default' ? ' · 排序: ' + state.sortKey + ' (' + (state.sortDir === 'asc' ? '升序' : '降序') + ')' : '');
    }

    if (elSelectAllVisible) {
      var selectedSet2 = new Set(state.selectedIds);
      var allVisibleSelected = rows.length > 0 && rows.every(function (r) { return selectedSet2.has(r.id); });
      elSelectAllVisible.checked = allVisibleSelected;
      elSelectAllVisible.indeterminate = !allVisibleSelected && rows.some(function (r) { return selectedSet2.has(r.id); });
    }
  }

  function syncSortHeaders() {
    document.querySelectorAll('[data-sort-key]').forEach(function (btn) {
      var key = btn.getAttribute('data-sort-key');
      var active = state.sortKey === key;
      btn.classList.toggle('is-sorted', active);
      var ind = btn.querySelector('.tma-sort-ind');
      if (ind) {
        ind.textContent = active ? (state.sortDir === 'asc' ? '↑' : '↓') : '↕';
      }
      var th = btn.closest('th');
      if (th) {
        th.setAttribute('aria-sort', active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
      }
    });
  }

  function syncCategoryPills() {
    document.querySelectorAll('[data-category]').forEach(function (btn) {
      var active = btn.getAttribute('data-category') === state.category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function syncViewMode() {
    document.querySelectorAll('[data-view-mode]').forEach(function (btn) {
      var active = btn.getAttribute('data-view-mode') === state.viewMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (elAnalyticsSection) {
      elAnalyticsSection.classList.toggle('is-hidden', state.viewMode === 'table');
    }
    if (elTableCard) {
      elTableCard.classList.toggle('is-hidden', state.viewMode === 'analytics');
    }
  }

  function syncCompareButton() {
    if (elCompareCount) elCompareCount.textContent = String(state.selectedIds.length);
  }

  /* --------------------------------------------------------------------------
   * Comparison & Citation Inspector Drawer
   * -------------------------------------------------------------------------- */
  function toggleSelectId(id) {
    var idx = state.selectedIds.indexOf(id);
    if (idx !== -1) {
      state.selectedIds.splice(idx, 1);
    } else {
      if (state.selectedIds.length >= 6) {
        showToast('最多同时对比 6 条文献记录');
        return false;
      }
      state.selectedIds.push(id);
    }
    syncCompareButton();
    return true;
  }

  function openDrawer(mode, singleId) {
    if (!elDrawerBackdrop || !elDrawerBody) return;
    if (mode === 'inspect' && singleId) {
      state.inspectedId = singleId;
      renderInspectorDrawer(singleId);
    } else {
      state.inspectedId = null;
      renderCompareDrawer();
    }
    elDrawerBackdrop.classList.add('is-open');
    elDrawerBackdrop.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    if (!elDrawerBackdrop) return;
    elDrawerBackdrop.classList.remove('is-open');
    elDrawerBackdrop.setAttribute('aria-hidden', 'true');
  }

  function renderInspectorDrawer(id) {
    var row = DATA.find(function (r) { return r.id === id; });
    if (!row) return;
    var isCompared = state.selectedIds.indexOf(row.id) !== -1;
    var peers = md5Map[row.md5] || [row];
    var avgKb = Math.round(DATA.reduce(function (a, b) { return a + b.pdfKb; }, 0) / DATA.length);
    var avgPages = (DATA.reduce(function (a, b) { return a + b.pages; }, 0) / DATA.length).toFixed(1);

    elDrawerTitle.textContent = row.pn + ' · 文献详查与核验';
    elDrawerSubtitle.textContent = '幻灯片 P' + row.slide + ' · 引用序号 #' + row.refIndex + ' · ' + (row.isZh ? '中文文献' : '英文文献');

    var peerHtml = peers.map(function (p) {
      return '<button type="button" class="v54-pill ' + (p.id === row.id ? 'v54-pill-accent' : '') + '" data-drawer-inspect="' + p.id + '">' +
        escapeHtml(p.pn) + ' (P' + p.slide + ')</button>';
    }).join('');

    elDrawerBody.innerHTML =
      '<div class="tma-compare-card">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<span class="v54-pill v54-pill-ink tma-pn-pill">' + escapeHtml(row.pn) + '</span>' +
          '<span class="v54-pill v54-pill-green">✓ 已Highlight (' + escapeHtml(row.highlighted) + ')</span>' +
        '</div>' +
        '<p style="margin:0;font-size:15px;font-weight:600;line-height:1.6;color:var(--v54-text);">' + escapeHtml(row.citation) + '</p>' +
        '<div class="tma-compare-kv">' +
          '<div><span class="tma-compare-k">PDF 体积</span><span class="tma-compare-v">' + escapeHtml(row.pdfSize) + '（全表均值 ' + avgKb + ' KB）</span></div>' +
          '<div><span class="tma-compare-k">总页数</span><span class="tma-compare-v">' + row.pages + ' 页（全表均值 ' + avgPages + ' 页）</span></div>' +
          '<div><span class="tma-compare-k">MD5 校验值</span><span class="tma-compare-v v54-mono" style="word-break:break-all;">' + escapeHtml(row.md5) + '</span></div>' +
          '<div><span class="tma-compare-k">跨页复用次数</span><span class="tma-compare-v">' + row.md5Count + ' 次</span></div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:4px;">' +
          '<button type="button" class="v54-btn v54-btn-pill" data-copy-md5="' + row.md5 + '">复制 MD5</button>' +
          '<button type="button" class="v54-btn v54-btn-primary v54-btn-pill" id="tmaDrawerToggleCompare">' + (isCompared ? '移出对比栏' : '加入对比栏') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="tma-compare-card">' +
        '<div class="tma-chart-title">同 MD5 跨幻灯片复用轨迹 (' + peers.length + ' 处)</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">' + peerHtml + '</div>' +
      '</div>';

    var toggleBtn = document.getElementById('tmaDrawerToggleCompare');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        toggleSelectId(row.id);
        renderAll();
        renderInspectorDrawer(row.id);
      });
    }

    elDrawerBody.querySelectorAll('[data-drawer-inspect]').forEach(function (b) {
      b.addEventListener('click', function () {
        renderInspectorDrawer(Number(b.getAttribute('data-drawer-inspect')));
      });
    });
  }

  function renderCompareDrawer() {
    var rows = DATA.filter(function (r) { return state.selectedIds.indexOf(r.id) !== -1; });
    elDrawerTitle.textContent = '文献对比抽屉 (' + rows.length + ' / 6)';
    elDrawerSubtitle.textContent = '勾选表格左侧复选框，可并排对比至多 6 篇文献的页数、PDF 体积、MD5 复用与引用信息';

    if (!rows.length) {
      elDrawerBody.innerHTML =
        '<div class="tma-compare-card" style="text-align:center;padding:36px 20px;">' +
          '<div style="font-size:15px;font-weight:700;">尚未选择待对比的文献行</div>' +
          '<p style="margin:6px 0 0;font-size:13px;color:var(--v54-text-secondary);">请在主表格中勾选任意行左侧的复选框（或点击「详情」后加入对比栏）。</p>' +
        '</div>';
      return;
    }

    var totalPages = rows.reduce(function (a, b) { return a + b.pages; }, 0);
    var totalKb = rows.reduce(function (a, b) { return a + b.pdfKb; }, 0);
    var uniqueMd5 = new Set(rows.map(function (r) { return r.md5; })).size;

    var cardsHtml = rows.map(function (r) {
      return (
        '<div class="tma-compare-card">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<span class="v54-pill v54-pill-ink tma-pn-pill">' + escapeHtml(r.pn) + '</span>' +
            '<button type="button" class="tma-icon-btn" data-remove-compare="' + r.id + '">移除</button>' +
          '</div>' +
          '<div style="font-size:13px;font-weight:600;line-height:1.5;">' + escapeHtml(r.citation) + '</div>' +
          '<div class="tma-compare-kv">' +
            '<div><span class="tma-compare-k">幻灯片</span><span class="tma-compare-v">P' + r.slide + ' (#' + r.refIndex + ')</span></div>' +
            '<div><span class="tma-compare-k">体积 / 页数</span><span class="tma-compare-v">' + escapeHtml(r.pdfSize) + ' · ' + r.pages + ' 页</span></div>' +
            '<div><span class="tma-compare-k">MD5</span><span class="tma-compare-v v54-mono">' + r.md5.slice(0, 12) + '…</span></div>' +
            '<div><span class="tma-compare-k">全表复用</span><span class="tma-compare-v">' + r.md5Count + ' 次</span></div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var matrixHtml =
      '<div class="tma-diff-table-wrap"><table class="tma-diff-table"><thead><tr><th>对比维度</th>' +
      rows.map(function (r) { return '<th>' + escapeHtml(r.pn) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      '<tr><th>幻灯片</th>' + rows.map(function (r) { return '<td>P' + r.slide + ' · #' + r.refIndex + '</td>'; }).join('') + '</tr>' +
      '<tr><th>语种归类</th>' + rows.map(function (r) { return '<td>' + (r.isZh ? '中文' : '英文') + '</td>'; }).join('') + '</tr>' +
      '<tr><th>PDF大小</th>' + rows.map(function (r) { return '<td class="v54-tabular">' + escapeHtml(r.pdfSize) + '</td>'; }).join('') + '</tr>' +
      '<tr><th>页数</th>' + rows.map(function (r) { return '<td class="v54-tabular">' + r.pages + ' 页</td>'; }).join('') + '</tr>' +
      '<tr><th>MD5 校验</th>' + rows.map(function (r) { return '<td class="v54-mono">' + r.md5.slice(0, 10) + '…</td>'; }).join('') + '</tr>' +
      '<tr><th>全表复用</th>' + rows.map(function (r) { return '<td>' + (r.md5Count > 1 ? '复用 ×' + r.md5Count : '独立唯一') + '</td>'; }).join('') + '</tr>' +
      '</tbody></table></div>';

    elDrawerBody.innerHTML =
      '<div class="v54-kpi-grid">' +
        '<div class="v54-kpi-cell"><span class="v54-kpi-label">已选篇数</span><span class="v54-kpi-value">' + rows.length + '</span></div>' +
        '<div class="v54-kpi-cell"><span class="v54-kpi-label">独立 MD5</span><span class="v54-kpi-value">' + uniqueMd5 + '</span></div>' +
        '<div class="v54-kpi-cell"><span class="v54-kpi-label">合计页数</span><span class="v54-kpi-value">' + totalPages + '</span></div>' +
        '<div class="v54-kpi-cell"><span class="v54-kpi-label">合计体积</span><span class="v54-kpi-value">' + formatSizeMB(totalKb) + '</span></div>' +
      '</div>' +
      matrixHtml +
      '<div class="tma-compare-grid">' + cardsHtml + '</div>';

    elDrawerBody.querySelectorAll('[data-remove-compare]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rid = Number(btn.getAttribute('data-remove-compare'));
        state.selectedIds = state.selectedIds.filter(function (x) { return x !== rid; });
        syncCompareButton();
        renderAll();
        renderCompareDrawer();
      });
    });
  }

  /* --------------------------------------------------------------------------
   * CSV Export Helper (for Filtered / Compared Subsets)
   * -------------------------------------------------------------------------- */
  function downloadCsvRows(rows, filename) {
    if (!rows.length) {
      showToast('当前没有可导出的数据行');
      return;
    }
    var header = ['PN', '幻灯片', '引用序号', '引用', 'PDF大小', '已Highlight', 'MD5', '页数'];
    var lines = [header.join(',')].concat(rows.map(function (r) {
      return [r.pn, r.slide, r.refIndex, r.citation, r.pdfSize, r.highlighted, r.md5, r.pages]
        .map(function (cell) {
          var s = String(cell).replace(/"/g, '""');
          return /[",\n\r]/.test(s) ? '"' + s + '"' : s;
        }).join(',');
    }));
    var blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('已导出 ' + rows.length + ' 行 CSV');
  }

  /* --------------------------------------------------------------------------
   * Render Cycle & Event Bindings
   * -------------------------------------------------------------------------- */
  function renderAll() {
    var rows = getFilteredRows();
    updateKpis(rows);
    renderSlideChart(rows);
    renderBreakdown(rows);
    renderActiveFilterChips();
    renderTable(rows);
    syncSortHeaders();
    syncCategoryPills();
    syncViewMode();
    syncCompareButton();
    if (elSearchClear) {
      elSearchClear.classList.toggle('is-visible', Boolean(state.search.trim()));
    }
  }

  function populateSlideSelect() {
    if (!elSlideSelect) return;
    var options = '<option value="all">全部幻灯片 (' + ALL_SLIDES.length + ' 页)</option>' +
      ALL_SLIDES.map(function (s) {
        var cnt = DATA.filter(function (r) { return r.slide === s; }).length;
        return '<option value="' + s + '">幻灯片 P' + s + ' (' + cnt + ' 篇)</option>';
      }).join('');
    elSlideSelect.innerHTML = options;
  }

  function copyMd5(md5) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(md5).then(function () {
        showToast('已复制 MD5: ' + md5);
      }).catch(function () {
        showToast('MD5: ' + md5);
      });
    } else {
      showToast('MD5: ' + md5);
    }
  }

  function bindEvents() {
    if (elSearch) {
      elSearch.addEventListener('input', function () {
        state.search = elSearch.value;
        renderAll();
      });
    }

    if (elSearchClear) {
      elSearchClear.addEventListener('click', function () {
        state.search = '';
        if (elSearch) {
          elSearch.value = '';
          elSearch.focus();
        }
        renderAll();
      });
    }

    // Keyboard shortcut: Cmd/Ctrl + K or '/' focuses Spotlight search
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (elSearch) elSearch.focus();
      } else if (e.key === '/' && document.activeElement !== elSearch && !/input|select|textarea/i.test((document.activeElement || {}).tagName || '')) {
        e.preventDefault();
        if (elSearch) elSearch.focus();
      } else if (e.key === 'Escape') {
        if (elDrawerBackdrop && elDrawerBackdrop.classList.contains('is-open')) {
          closeDrawer();
        }
      }
    });

    document.querySelectorAll('[data-category]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.category = btn.getAttribute('data-category') || 'all';
        renderAll();
      });
    });

    document.querySelectorAll('[data-view-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.viewMode = btn.getAttribute('data-view-mode') || 'all';
        syncViewMode();
      });
    });

    document.querySelectorAll('[data-mobile-layout]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mobileLayout = btn.getAttribute('data-mobile-layout') || 'cards';
        document.querySelectorAll('[data-mobile-layout]').forEach(function (b) {
          var active = b.getAttribute('data-mobile-layout') === state.mobileLayout;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        var isScroll = state.mobileLayout === 'scroll';
        if (elTableWrap) elTableWrap.classList.toggle('is-scroll-mode', isScroll);
        if (elTableCard) elTableCard.classList.toggle('is-scroll-mode-card', isScroll);
      });
    });

    if (elSlideSelect) {
      elSlideSelect.addEventListener('change', function () {
        state.slide = elSlideSelect.value || 'all';
        renderAll();
      });
    }

    document.querySelectorAll('[data-sort-key]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sort-key');
        if (state.sortKey === key) {
          if (state.sortDir === 'asc') {
            state.sortDir = 'desc';
          } else {
            state.sortKey = 'default';
            state.sortDir = 'asc';
          }
        } else {
          state.sortKey = key;
          state.sortDir = 'asc';
        }
        renderAll();
      });
    });

    if (elSelectAllVisible) {
      elSelectAllVisible.addEventListener('change', function () {
        var visible = getFilteredRows();
        if (elSelectAllVisible.checked) {
          visible.slice(0, 6).forEach(function (r) {
            if (state.selectedIds.indexOf(r.id) === -1 && state.selectedIds.length < 6) {
              state.selectedIds.push(r.id);
            }
          });
          if (visible.length > 6) {
            showToast('已选取前 6 条可见记录加入对比（上限 6 条）');
          }
        } else {
          var visSet = new Set(visible.map(function (r) { return r.id; }));
          state.selectedIds = state.selectedIds.filter(function (id) { return !visSet.has(id); });
        }
        renderAll();
      });
    }

    // Delegated table & drawer clicks
    document.addEventListener('click', function (e) {
      var target = e.target;
      var inspectBtn = target.closest('[data-inspect-id]');
      if (inspectBtn) {
        openDrawer('inspect', Number(inspectBtn.getAttribute('data-inspect-id')));
        return;
      }

      var copyBtn = target.closest('[data-copy-md5]');
      if (copyBtn) {
        copyMd5(copyBtn.getAttribute('data-copy-md5'));
        return;
      }

      var slideBtn = target.closest('[data-filter-slide]');
      if (slideBtn) {
        var s = slideBtn.getAttribute('data-filter-slide');
        state.slide = String(state.slide) === String(s) ? 'all' : s;
        if (elSlideSelect) elSlideSelect.value = state.slide;
        renderAll();
        return;
      }

      var md5Btn = target.closest('[data-md5-filter]');
      if (md5Btn) {
        var m = md5Btn.getAttribute('data-md5-filter');
        state.md5Filter = state.md5Filter === m ? '' : m;
        renderAll();
      }
    });

    if (elTbody) {
      elTbody.addEventListener('change', function (e) {
        var cb = e.target.closest('[data-select-id]');
        if (!cb) return;
        var id = Number(cb.getAttribute('data-select-id'));
        var ok = toggleSelectId(id);
        if (!ok) {
          cb.checked = false;
        } else {
          var tr = cb.closest('tr');
          if (tr) tr.classList.toggle('is-compared', cb.checked);
        }
        var visible = getFilteredRows();
        if (elSelectAllVisible) {
          var selectedSet = new Set(state.selectedIds);
          elSelectAllVisible.checked = visible.length > 0 && visible.every(function (r) { return selectedSet.has(r.id); });
        }
      });
    }

    if (elOpenCompareBtn) {
      elOpenCompareBtn.addEventListener('click', function () {
        openDrawer('compare');
      });
    }

    if (elDrawerClose) elDrawerClose.addEventListener('click', closeDrawer);
    if (elDrawerBackdrop) {
      elDrawerBackdrop.addEventListener('click', function (e) {
        if (e.target === elDrawerBackdrop) closeDrawer();
      });
    }

    if (elDrawerClearCompare) {
      elDrawerClearCompare.addEventListener('click', function () {
        state.selectedIds = [];
        renderAll();
        if (state.inspectedId) {
          renderInspectorDrawer(state.inspectedId);
        } else {
          renderCompareDrawer();
        }
      });
    }

    if (elDrawerExportCompare) {
      elDrawerExportCompare.addEventListener('click', function () {
        var rows = state.inspectedId
          ? DATA.filter(function (r) { return r.id === state.inspectedId; })
          : DATA.filter(function (r) { return state.selectedIds.indexOf(r.id) !== -1; });
        downloadCsvRows(rows, 'TMA在线表_对比导出_' + rows.length + '行.csv');
      });
    }

    if (elExportFilteredBtn) {
      elExportFilteredBtn.addEventListener('click', function () {
        var rows = getFilteredRows();
        downloadCsvRows(rows, 'TMA在线表_筛选导出_' + rows.length + '行.csv');
      });
    }

    var emptyReset = document.getElementById('tmaEmptyReset');
    if (emptyReset) emptyReset.addEventListener('click', resetAllFilters);
  }

  initThemeControls();
  populateSlideSelect();
  bindEvents();
  renderAll();
})();
