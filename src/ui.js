const MOBILE_QUERY = '(max-width: 900px)';
const REGION_ORDER = [
  'north-america',
  'latin-america',
  'europe',
  'middle-east',
  'africa',
  'east-asia',
  'southeast-asia',
  'south-asia',
  'central-asia',
  'oceania',
];
const STATUS_OPTIONS = [
  { id: 'all', label: '全部' },
  { id: 'operating', label: '运营中' },
  { id: 'construction', label: '在建' },
  { id: 'planned', label: '规划中' },
];

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '#';
  } catch {
    return '#';
  }
}

/** Split "1.2 GW（园区总容量）" into a serif headline and a small qualifier. */
export function splitHeadline(headline) {
  const text = String(headline ?? '未披露').trim();
  const match = text.match(/^(.*?)[（(](.+)[）)]\s*$/);
  if (match && match[1].trim()) return { main: match[1].trim(), qualifier: match[2].trim() };
  return { main: text || '未披露', qualifier: '' };
}

function formatCoords(lat, lng) {
  const latValue = Number.isFinite(lat) ? lat : 0;
  const lngValue = Number.isFinite(lng) ? lng : 0;
  const latHemisphere = latValue >= 0 ? 'N' : 'S';
  const lngHemisphere = lngValue >= 0 ? 'E' : 'W';
  const latAbs = Math.abs(latValue).toFixed(1);
  const lngAbs = Math.abs(lngValue).toFixed(1);
  return `${latAbs === '0.0' ? '0.0' : latAbs}°${latHemisphere} / ${lngAbs === '0.0' ? '0.0' : lngAbs}°${lngHemisphere}`;
}

function normalizeText(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase();
}

export function initAtlasUI({ centers, meta, callbacks = {} }) {
  const byId = new Map(centers.map((center) => [center.id, center]));
  const $ = (selector) => document.querySelector(selector);

  const app = $('#app');
  const stage = $('#stage');
  const markerLayer = $('#marker-layer');
  const topbarMeta = $('#topbar-meta');
  const directoryBtn = $('#directory-btn');
  const directoryCount = $('#directory-count');
  const aboutBtn = $('#about-btn');
  const quickFilters = $('#quick-filters');
  const readoutCoords = $('#readout-coords');
  const connector = $('#connector');
  const connectorLine = $('#connector-line');
  const connectorDot = $('#connector-dot');
  const peek = $('#peek');
  const peekStatus = $('#peek-status');
  const peekName = $('#peek-name');
  const peekLoc = $('#peek-loc');
  const peekMetric = $('#peek-metric');
  const card = $('#detail-card');
  const detailCatalog = $('#detail-catalog');
  const detailStatus = $('#detail-status');
  const detailClose = $('#detail-close');
  const detailScroll = $('#detail-scroll');
  const scrim = $('#scrim');
  const directory = $('#directory');
  const directoryClose = $('#directory-close');
  const directorySub = $('#directory-sub');
  const searchInput = $('#directory-search');
  const searchClear = $('#search-clear');
  const drawerStatus = $('#drawer-status');
  const regionFilter = $('#region-filter');
  const directoryResult = $('#directory-result');
  const filterReset = $('#filter-reset');
  const directoryList = $('#directory-list');
  const directoryEmpty = $('#directory-empty');
  const emptyReset = $('#empty-reset');
  const aboutModal = $('#about-modal');
  const aboutClose = $('#about-close');
  const aboutDone = $('#about-done');
  const aboutGrid = $('#about-grid');
  const toast = $('#toast');
  const statTotal = $('#stat-total');
  const statCountries = $('#stat-countries');
  const statOperating = $('#stat-operating');

  const state = {
    status: 'all',
    region: 'all',
    query: '',
    activeId: null,
    peekId: null,
    drawerOpen: false,
    aboutOpen: false,
    lastAnchor: null,
    drawerReturnFocus: null,
    aboutReturnFocus: null,
    drawerHideTimer: 0,
    cardHideTimer: 0,
    modalHideTimer: 0,
    toastTimer: 0,
    lastReadoutAt: 0,
  };

  const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;
  const countryCount = new Set(centers.map((center) => center.countryCode)).size;
  const sourceCount = new Set(centers.flatMap((center) => (center.sources || []).map((source) => source.url))).size;
  const counts = { all: centers.length, operating: 0, construction: 0, planned: 0 };
  for (const center of centers) counts[center.status] = (counts[center.status] || 0) + 1;
  const updatedLabel = meta?.updated ? meta.updated.slice(0, 7).replace('-', '.') : '2026.12';

  function getGlobeCenters() {
    if (state.status === 'all') return centers;
    return centers.filter((center) => center.status === state.status);
  }

  function getDirectoryCenters() {
    const tokens = normalizeText(state.query).split(/\s+/).filter(Boolean);
    return centers.filter((center) => {
      if (state.status !== 'all' && center.status !== state.status) return false;
      if (state.region !== 'all' && center.region !== state.region) return false;
      if (!tokens.length) return true;
      const haystack = normalizeText(
        [
          center.nameZh,
          center.name,
          center.operator,
          center.country,
          center.city,
          center.regionLabel,
          center.statusLabel,
          ...(center.partners || []),
        ].join(' '),
      );
      return tokens.every((token) => haystack.includes(token));
    });
  }

  function renderStatusChips() {
    const markup = STATUS_OPTIONS.map(
      (option) =>
        `<button class="chip" type="button" data-status="${option.id}" aria-pressed="${state.status === option.id}"><span class="chip__dot" aria-hidden="true"></span><span>${option.label}</span><span class="chip__count">${counts[option.id] || 0}</span></button>`,
    ).join('');
    quickFilters.innerHTML = markup;
    drawerStatus.innerHTML = markup;
    quickFilters.setAttribute('aria-label', `按建设状态筛选，共 ${centers.length} 个节点`);
    drawerStatus.setAttribute('aria-label', `在目录中按建设状态筛选，共 ${centers.length} 个节点`);
  }

  function syncChipPressed() {
    document.querySelectorAll('.filter-chips .chip').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.status === state.status));
    });
  }

  function populateRegions() {
    const regionMap = new Map();
    for (const center of centers) {
      const existing = regionMap.get(center.region) || { id: center.region, label: center.regionLabel || center.region, count: 0 };
      existing.count += 1;
      regionMap.set(center.region, existing);
    }
    const ordered = [...regionMap.values()].sort((a, b) => {
      const ai = REGION_ORDER.indexOf(a.id);
      const bi = REGION_ORDER.indexOf(b.id);
      if (ai !== bi) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      return a.label.localeCompare(b.label, 'zh-CN');
    });
    regionFilter.innerHTML = `<option value="all">全部地区</option>${ordered
      .map((region) => `<option value="${escapeHtml(region.id)}">${escapeHtml(region.label)}（${region.count}）</option>`)
      .join('')}`;
  }

  function renderDirectory() {
    const list = getDirectoryCenters();
    const hasFilters = state.status !== 'all' || state.region !== 'all' || state.query.trim() !== '';
    directoryList.innerHTML = list
      .map((center) => {
        const scale = splitHeadline(center.scale?.headline);
        const summaryParts = [center.country, center.city, center.operator].filter(Boolean);
        return `<button class="place${center.id === state.activeId ? ' is-selected' : ''}" type="button" data-id="${escapeHtml(center.id)}" aria-label="${escapeHtml(`${center.nameZh}，${center.country}，${center.statusLabel}，${scale.main}`)}">
          <span class="place__index" aria-hidden="true">${escapeHtml(center.catalogNo)}</span>
          <span class="place__body">
            <span class="place__title">${escapeHtml(center.nameZh)}</span>
            <span class="place__meta">${escapeHtml(summaryParts.join(' · '))}</span>
          </span>
          <span class="place__side">
            <span class="place__metric" title="${escapeHtml(center.scale?.headline || '')}">${escapeHtml(scale.main)}</span>
            <span class="place__status" data-status="${escapeHtml(center.status)}"><i aria-hidden="true"></i>${escapeHtml(center.statusLabel)}</span>
          </span>
        </button>`;
      })
      .join('');
    directoryList.hidden = list.length === 0;
    directoryEmpty.hidden = list.length !== 0;
    directoryResult.textContent = hasFilters ? `显示 ${list.length} / ${centers.length} 个节点` : `共 ${centers.length} 个节点`;
    filterReset.hidden = !hasFilters;
    searchClear.hidden = state.query.length === 0;
    regionFilter.value = state.region;
  }

  function updateDirectorySelection() {
    directoryList.querySelectorAll('.place').forEach((button) => {
      button.classList.toggle('is-selected', button.dataset.id === state.activeId);
    });
  }

  function setScrim(kind) {
    scrim.classList.remove('is-for-drawer', 'is-for-modal', 'is-for-detail');
    if (kind) {
      scrim.classList.add(`is-for-${kind}`, 'is-visible');
    } else {
      scrim.classList.remove('is-visible');
    }
  }

  function applyStatusFilter() {
    syncChipPressed();
    const globeCenters = getGlobeCenters();
    const visibleIds = new Set(globeCenters.map((center) => center.id));
    if (state.activeId && !visibleIds.has(state.activeId)) {
      closeDetail({ restoreFocus: false });
    }
    hidePeek();
    callbacks.onFilterChange?.(globeCenters.map((center) => center.id));
    renderDirectory();
  }

  function setStatus(status) {
    if (!STATUS_OPTIONS.some((option) => option.id === status) || state.status === status) return;
    state.status = status;
    applyStatusFilter();
  }

  function resetAllFilters() {
    state.status = 'all';
    state.region = 'all';
    state.query = '';
    searchInput.value = '';
    regionFilter.value = 'all';
    applyStatusFilter();
  }

  function showToast(message) {
    window.clearTimeout(state.toastTimer);
    toast.textContent = message;
    toast.classList.add('is-visible');
    state.toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2400);
  }

  function renderDetail(center) {
    const scale = splitHeadline(center.scale?.headline);
    const statusLabel = center.statusLabel || '';
    const location = [center.country, center.city, center.regionLabel].filter(Boolean).join(' · ');
    const partners = center.partners?.length ? center.partners.join('、') : '未披露';
    const facts = [
      ['当前状态', statusLabel],
      ['归属 / 运营', center.operator || '未披露'],
      ['合作企业', partners],
      ['占地面积', center.area || '未披露'],
      ['建成 / 投运', center.completion || '未披露'],
    ];
    const notes = (center.details || [])
      .filter(Boolean)
      .map((note) => `<li class="detail-note">${escapeHtml(note)}</li>`)
      .join('');
    const sources = (center.sources || [])
      .map(
        (source) =>
          `<li><a class="source-link" href="${escapeHtml(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">
            <span class="source-link__meta">${escapeHtml(source.publisher || '来源')} · ${escapeHtml(source.date || '未标注')}</span>
            <span class="source-link__title">${escapeHtml(source.title || source.url)}</span>
            <svg class="icon" aria-hidden="true"><use href="#i-external"></use></svg>
          </a></li>`,
      )
      .join('');
    const metaUpdated = center.verifiedAt || meta?.updated || '2026-12-30';

    detailCatalog.textContent = center.catalogNo || String(center.index || '').padStart(2, '0');
    detailStatus.dataset.status = center.status;
    detailStatus.textContent = statusLabel;
    detailScroll.innerHTML = `
      <p class="detail-loc"><svg class="icon" aria-hidden="true"><use href="#i-pin"></use></svg><span>${escapeHtml(location)}</span></p>
      <h2 class="detail-title" id="detail-title">${escapeHtml(center.nameZh)}</h2>
      <p class="detail-name-en">${escapeHtml(center.name)}</p>
      <div class="metric" data-status="${escapeHtml(center.status)}">
        <div class="metric__label"><span>公开披露规模</span><em>SCALE / ${escapeHtml(center.status === 'planned' ? 'PLANNED' : center.status === 'construction' ? 'BUILDING' : 'LIVE')}</em></div>
        <div class="metric__main">
          <strong class="metric__value${scale.main === '未披露' ? ' metric__value--muted' : ''}">${escapeHtml(scale.main)}</strong>
          ${scale.qualifier ? `<span class="metric__qualifier">${escapeHtml(scale.qualifier)}</span>` : ''}
        </div>
        <p class="metric__note">${escapeHtml(center.scale?.note || '公开来源未说明该数字的统计口径，请结合来源链接判断。')}</p>
      </div>
      <dl class="facts">
        ${facts
          .map(
            ([term, value]) =>
              `<div class="fact"><dt>${escapeHtml(term)}</dt><dd>${escapeHtml(value)}</dd></div>`,
          )
          .join('')}
      </dl>
      <p class="detail-summary">${escapeHtml(center.summary || '暂无简介。')}</p>
      ${notes ? `<ul class="detail-notes" aria-label="补充说明">${notes}</ul>` : ''}
      <section class="sources" aria-label="信息来源">
        <h3 class="section-title"><span>信息来源</span><span>${(center.sources || []).length} 条 · 原文链接</span></h3>
        <ul class="source-list">${sources || '<li class="detail-note">来源信息待补充。</li>'}</ul>
        <div class="detail-foot"><span>资料核对 ${escapeHtml(metaUpdated)}</span><span>口径详见上方说明</span></div>
      </section>`;
    detailScroll.scrollTop = 0;
  }

  function anchorFromPin(id) {
    if (!id) return null;
    const pin = markerLayer.querySelector(`.pin[data-id="${id}"]`);
    if (!pin || pin.hidden || pin.classList.contains('is-behind')) return null;
    const rect = pin.getBoundingClientRect();
    return { id, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, visible: true };
  }

  function clearConnector() {
    connector.classList.remove('is-visible');
  }

  function positionDetail(anchor) {
    if (!state.activeId || card.hidden) {
      clearConnector();
      return;
    }
    if (isMobile()) {
      card.style.left = '';
      card.style.top = '';
      clearConnector();
      return;
    }
    const cardWidth = card.offsetWidth || 396;
    const cardHeight = card.offsetHeight || 420;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Leave a clear gutter for the scene tools that live along the right edge.
    const maxRight = Math.max(340, vw - 100);
    let x;
    let y;
    let anchored = false;
    if (anchor && anchor.visible && anchor.x >= 0 && anchor.x <= vw && anchor.y >= 0 && anchor.y <= vh) {
      x = anchor.x + 30;
      if (x + cardWidth > maxRight) x = anchor.x - cardWidth - 30;
      x = clamp(x, 24, Math.max(24, maxRight - cardWidth));
      y = clamp(anchor.y - 96, 22, Math.max(22, vh - cardHeight - 22));
      anchored = true;
    } else {
      x = app.classList.contains('has-globe-error')
        ? Math.max(24, Math.round((vw - cardWidth) / 2))
        : Math.max(24, maxRight - cardWidth);
      y = clamp((vh - cardHeight) / 2, 22, Math.max(22, vh - cardHeight - 22));
    }
    card.style.left = `${Math.round(x)}px`;
    card.style.top = `${Math.round(y)}px`;

    if (anchored) {
      const cardRight = x + cardWidth;
      const cardBottom = y + cardHeight;
      let endX;
      let endY;
      if (anchor.x < x) {
        endX = x;
        endY = clamp(anchor.y, y + 24, cardBottom - 24);
      } else if (anchor.x > cardRight) {
        endX = cardRight;
        endY = clamp(anchor.y, y + 24, cardBottom - 24);
      } else if (anchor.y < y) {
        endX = clamp(anchor.x, x + 24, cardRight - 24);
        endY = y;
      } else {
        endX = clamp(anchor.x, x + 24, cardRight - 24);
        endY = cardBottom;
      }
      connectorLine.setAttribute('x1', String(anchor.x));
      connectorLine.setAttribute('y1', String(anchor.y));
      connectorLine.setAttribute('x2', String(endX));
      connectorLine.setAttribute('y2', String(endY));
      connectorDot.setAttribute('cx', String(anchor.x));
      connectorDot.setAttribute('cy', String(anchor.y));
      connector.classList.add('is-visible');
    } else {
      clearConnector();
    }
  }

  function positionPeek() {
    if (!state.peekId) return;
    if (isMobile()) {
      peek.hidden = true;
      return;
    }
    const pin = markerLayer.querySelector(`.pin[data-id="${state.peekId}"]`);
    if (!pin || pin.hidden || pin.classList.contains('is-behind')) {
      peek.hidden = true;
      return;
    }
    const rect = pin.getBoundingClientRect();
    const anchorX = rect.left + rect.width / 2;
    const anchorY = rect.top + rect.height / 2;
    const width = peek.offsetWidth || 236;
    const height = peek.offsetHeight || 110;
    let x = anchorX + 26;
    if (x + width > window.innerWidth - 16) x = anchorX - width - 26;
    x = clamp(x, 12, Math.max(12, window.innerWidth - width - 12));
    const y = clamp(anchorY - height / 2, 12, Math.max(12, window.innerHeight - height - 12));
    peek.style.left = `${Math.round(x)}px`;
    peek.style.top = `${Math.round(y)}px`;
  }

  function showPeek(id) {
    if (!id || state.activeId === id) {
      hidePeek();
      return;
    }
    if (isMobile()) return;
    const center = byId.get(id);
    if (!center) return;
    const scale = splitHeadline(center.scale?.headline);
    state.peekId = id;
    peek.dataset.status = center.status;
    peekStatus.textContent = center.statusLabel;
    peekName.textContent = center.nameZh;
    peekLoc.textContent = [center.country, center.city].filter(Boolean).join(' · ');
    peekMetric.textContent = scale.main;
    peek.hidden = false;
    positionPeek();
  }

  function hidePeek() {
    state.peekId = null;
    peek.hidden = true;
  }

  function handleFrame(anchor, view) {
    state.lastAnchor = anchor || null;
    if (state.activeId && !card.hidden) positionDetail(state.lastAnchor);
    if (state.peekId && !peek.hidden) positionPeek();

    if (view) {
      const now = performance.now();
      if (now - state.lastReadoutAt > 120) {
        state.lastReadoutAt = now;
        readoutCoords.textContent = formatCoords(view.lat, view.lng);
      }
    }
  }

  function openCenter(id, { focusCard = false, fly = true } = {}) {
    const center = byId.get(id);
    if (!center) return;
    window.clearTimeout(state.cardHideTimer);
    hidePeek();
    const wasOpen = card.classList.contains('is-open') && !card.hidden;
    state.activeId = id;
    renderDetail(center);
    card.hidden = false;
    app.classList.add('has-detail');
    updateDirectorySelection();
    positionDetail(anchorFromPin(id) || state.lastAnchor);
    if (!wasOpen) {
      // Make sure the browser paints the initial transform before the open transition.
      requestAnimationFrame(() => {
        if (state.activeId === id) card.classList.add('is-open');
      });
    } else {
      card.classList.add('is-open');
    }
    callbacks.onActiveChange?.(center);
    if (fly) callbacks.onFlyTo?.(center);
    if (focusCard) detailClose.focus({ preventScroll: true });
  }

  function closeDetail({ restoreFocus = true } = {}) {
    const id = state.activeId;
    const wasOpen = Boolean(id) || card.classList.contains('is-open');
    if (!wasOpen) {
      app.classList.remove('has-detail');
      card.hidden = true;
      clearConnector();
      return;
    }
    state.activeId = null;
    hidePeek();
    card.classList.remove('is-open');
    app.classList.remove('has-detail');
    updateDirectorySelection();
    clearConnector();
    callbacks.onActiveChange?.(null);
    window.clearTimeout(state.cardHideTimer);
    state.cardHideTimer = window.setTimeout(() => {
      if (!state.activeId) card.hidden = true;
    }, 320);
    if (restoreFocus) {
      const pin = id ? markerLayer.querySelector(`.pin[data-id="${id}"]`) : null;
      if (pin && !pin.hidden && !pin.classList.contains('is-behind')) {
        pin.focus({ preventScroll: true });
      } else if (stage && document.body.contains(stage)) {
        stage.focus({ preventScroll: true });
      }
    }
  }

  function openDirectory() {
    if (state.aboutOpen) closeAbout({ restoreFocus: false });
    if (state.activeId) closeDetail({ restoreFocus: false });
    window.clearTimeout(state.drawerHideTimer);
    state.drawerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : directoryBtn;
    state.drawerOpen = true;
    directory.hidden = false;
    renderDirectory();
    setScrim('drawer');
    directoryBtn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      directory.classList.add('is-open');
      window.setTimeout(() => {
        if (state.drawerOpen) searchInput.focus({ preventScroll: true });
      }, 260);
    });
  }

  function closeDirectory({ restoreFocus = true } = {}) {
    if (!state.drawerOpen) {
      if (!directory.hidden) directory.hidden = true;
      return;
    }
    state.drawerOpen = false;
    directory.classList.remove('is-open');
    directoryBtn.setAttribute('aria-expanded', 'false');
    setScrim(null);
    window.clearTimeout(state.drawerHideTimer);
    state.drawerHideTimer = window.setTimeout(() => {
      if (!state.drawerOpen) directory.hidden = true;
    }, 470);
    if (restoreFocus) {
      const target = state.drawerReturnFocus;
      if (target instanceof HTMLElement && target.isConnected && target.offsetParent !== null) {
        target.focus({ preventScroll: true });
      } else {
        directoryBtn.focus({ preventScroll: true });
      }
    }
  }

  function openAbout() {
    if (state.aboutOpen) return;
    if (state.drawerOpen) closeDirectory({ restoreFocus: false });
    if (state.activeId) closeDetail({ restoreFocus: false });
    window.clearTimeout(state.modalHideTimer);
    state.aboutReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : aboutBtn;
    state.aboutOpen = true;
    aboutModal.hidden = false;
    setScrim('modal');
    aboutBtn.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      aboutModal.classList.add('is-open');
      aboutClose.focus({ preventScroll: true });
    });
  }

  function closeAbout({ restoreFocus = true } = {}) {
    if (!state.aboutOpen) {
      if (!aboutModal.hidden) aboutModal.hidden = true;
      return;
    }
    state.aboutOpen = false;
    aboutModal.classList.remove('is-open');
    aboutBtn.setAttribute('aria-expanded', 'false');
    setScrim(null);
    window.clearTimeout(state.modalHideTimer);
    state.modalHideTimer = window.setTimeout(() => {
      if (!state.aboutOpen) aboutModal.hidden = true;
    }, 340);
    if (restoreFocus) {
      const target = state.aboutReturnFocus;
      if (target instanceof HTMLElement && target.isConnected && target.offsetParent !== null) {
        target.focus({ preventScroll: true });
      } else {
        aboutBtn.focus({ preventScroll: true });
      }
    }
  }

  function focusableIn(container) {
    return [...container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
      (element) => element.offsetParent !== null || element === document.activeElement,
    );
  }

  function trapFocus(event, container) {
    const focusable = focusableIn(container);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !container.contains(active)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    } else if (active === last || !container.contains(active)) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      if (state.aboutOpen) {
        event.preventDefault();
        closeAbout();
      } else if (state.drawerOpen) {
        event.preventDefault();
        closeDirectory();
      } else if (state.activeId) {
        event.preventDefault();
        closeDetail();
      } else if (!peek.hidden) {
        hidePeek();
      }
      return;
    }
    if (event.key === 'Tab') {
      if (state.aboutOpen) trapFocus(event, aboutModal);
      else if (state.drawerOpen) trapFocus(event, directory);
    }
  }

  // ---- static content / counts ----
  topbarMeta.textContent = `公开资料持续校订 · ${updatedLabel}`;
  statTotal.textContent = String(centers.length);
  statCountries.textContent = String(countryCount);
  statOperating.textContent = String(counts.operating);
  directoryCount.textContent = String(centers.length);
  directorySub.textContent = `${centers.length} 个算力中心 · ${countryCount} 个国家与地区`;
  aboutGrid.innerHTML = [
    [centers.length, '收录算力节点'],
    [countryCount, '国家与地区'],
    [counts.operating, '已投运 / 运营中'],
    [sourceCount, '公开来源链接'],
  ]
    .map(([value, label]) => `<div class="about-stat"><strong>${value}</strong><span>${label}</span></div>`)
    .join('');

  renderStatusChips();
  populateRegions();
  renderDirectory();

  // ---- events ----
  [quickFilters, drawerStatus].forEach((container) => {
    container.addEventListener('click', (event) => {
      const button = event.target.closest('.chip');
      if (!button) return;
      setStatus(button.dataset.status);
    });
  });

  directoryBtn.addEventListener('click', openDirectory);
  directoryClose.addEventListener('click', () => closeDirectory());
  aboutBtn.addEventListener('click', openAbout);
  aboutClose.addEventListener('click', () => closeAbout());
  aboutDone.addEventListener('click', () => closeAbout());
  detailClose.addEventListener('click', () => closeDetail());

  scrim.addEventListener('click', () => {
    if (state.aboutOpen) closeAbout();
    else if (state.drawerOpen) closeDirectory();
  });

  searchInput.addEventListener('input', () => {
    state.query = searchInput.value;
    searchClear.hidden = state.query.length === 0;
    directoryList.scrollTop = 0;
    renderDirectory();
  });

  searchClear.addEventListener('click', () => {
    state.query = '';
    searchInput.value = '';
    searchClear.hidden = true;
    searchInput.focus({ preventScroll: true });
    renderDirectory();
  });

  regionFilter.addEventListener('change', () => {
    state.region = regionFilter.value;
    directoryList.scrollTop = 0;
    renderDirectory();
  });

  filterReset.addEventListener('click', resetAllFilters);
  emptyReset.addEventListener('click', resetAllFilters);

  directoryList.addEventListener('click', (event) => {
    const button = event.target.closest('.place');
    if (!button) return;
    const id = button.dataset.id;
    if (!id) return;
    closeDirectory({ restoreFocus: false });
    openCenter(id, { focusCard: true, fly: true });
  });

  document.addEventListener('keydown', onKeyDown);

  window.addEventListener('resize', () => {
    if (isMobile()) {
      card.style.left = '';
      card.style.top = '';
      clearConnector();
    } else if (state.activeId && !card.hidden) {
      positionDetail(state.lastAnchor);
    }
    if (state.peekId) positionPeek();
  });

  return {
    openCenter,
    closeDetail,
    showPeek,
    hidePeek,
    handleFrame,
    openDirectory,
    closeDirectory,
    openAbout,
    closeAbout,
    hideAllForRoute: () => {
      hidePeek();
    },
    showToast,
    getActiveId: () => state.activeId,
  };
}
