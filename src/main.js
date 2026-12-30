import '@fontsource-variable/manrope';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './style.css';

import dataset from './data/centers.json';
import { ComputeGlobe } from './globe.js';
import { initAtlasUI } from './ui.js';

const { centers, meta } = dataset;
const required = ['#app', '#stage', '#globe-canvas', '#marker-layer'];
if (required.some((selector) => !document.querySelector(selector))) {
  throw new Error('[Compute Atlas] 页面结构不完整，缺少必要的挂载节点。');
}

const app = document.querySelector('#app');
const stage = document.querySelector('#stage');
const canvas = document.querySelector('#globe-canvas');
const markerLayer = document.querySelector('#marker-layer');
const globeLoader = document.querySelector('#globe-loader');
const globeFallback = document.querySelector('#globe-fallback');
const rotateBtn = document.querySelector('#rotate-btn');
const zoomInBtn = document.querySelector('#zoom-in');
const zoomOutBtn = document.querySelector('#zoom-out');
const resetBtn = document.querySelector('#reset-btn');

let globe = null;
let ui = null;
let globeFailed = false;

function setSceneToolsEnabled(enabled) {
  [rotateBtn, zoomInBtn, zoomOutBtn, resetBtn].forEach((button) => {
    if (!button) return;
    button.disabled = !enabled;
  });
  document.querySelector('.scene-tools')?.setAttribute('aria-hidden', enabled ? 'false' : 'true');
}

function syncAutoRotateUi() {
  if (!rotateBtn || !globe) return;
  const enabled = Boolean(globe.autoRotateEnabled && !globe.reducedMotion);
  rotateBtn.setAttribute('aria-pressed', String(enabled));
  rotateBtn.classList.toggle('is-off', !enabled);
  if (globe.reducedMotion) {
    rotateBtn.disabled = true;
    rotateBtn.setAttribute('aria-label', '自动旋转（已跟随系统减少动态效果设置关闭）');
    rotateBtn.title = '已跟随系统的“减少动态效果”设置关闭';
  } else {
    rotateBtn.disabled = false;
    rotateBtn.setAttribute('aria-label', enabled ? '暂停自动旋转' : '开启自动旋转');
    rotateBtn.title = enabled ? '暂停自动旋转' : '开启自动旋转';
  }
}

function showGlobeFallback(error) {
  globeFailed = true;
  if (error) console.warn('[Compute Atlas] 3D 地球暂不可用，已切换到节点目录模式。', error?.message || error);
  if (globeLoader) globeLoader.hidden = true;
  if (globeFallback) globeFallback.hidden = false;
  setSceneToolsEnabled(false);
  app.classList.remove('is-loading');
  app.classList.add('is-ready', 'has-globe-error');
}

function closeDetailForReset() {
  ui?.closeDetail({ restoreFocus: false });
  ui?.hidePeek();
}

function resetView() {
  closeDetailForReset();
  globe?.resetView();
}

function bindControls() {
  zoomInBtn?.addEventListener('click', () => globe?.zoomBy(0.9));
  zoomOutBtn?.addEventListener('click', () => globe?.zoomBy(1.1));
  resetBtn?.addEventListener('click', resetView);
  rotateBtn?.addEventListener('click', () => {
    if (!globe || globe.reducedMotion) return;
    globe.setAutoRotate(!globe.autoRotateEnabled);
    syncAutoRotateUi();
  });
  document.querySelector('#fallback-directory')?.addEventListener('click', () => ui?.openDirectory());
}

// ---- UI first: it owns the DOM overlays and does not require WebGL. ----
try {
  globe = new ComputeGlobe({
    stage,
    canvas,
    markerLayer,
    callbacks: {
      onReady: () => {
        // `init()` resolves after this callback; main() continues with setCenters.
      },
      onError: (error) => {
        globeFailed = true;
        showGlobeFallback(error);
      },
      onPinSelect: (id) => ui?.openCenter(id, { fly: true }),
      onHover: (id) => {
        if (id) ui?.showPeek(id);
        else ui?.hidePeek();
      },
      onBackgroundClick: () => {
        ui?.hidePeek();
        ui?.closeDetail({ restoreFocus: false });
      },
      onFrame: (anchor, view) => ui?.handleFrame(anchor, view),
      onUserInteract: () => ui?.hidePeek(),
      onResetView: resetView,
    },
  });
} catch (error) {
  globe = null;
  showGlobeFallback(error);
}

ui = initAtlasUI({
  centers,
  meta,
  callbacks: {
    onFilterChange: (ids) => {
      globe?.setVisibleIds?.(ids);
    },
    onActiveChange: (center) => {
      globe?.setActive?.(center?.id ?? null);
    },
    onFlyTo: (center) => {
      globe?.flyTo?.(center);
    },
  },
});

bindControls();

(async () => {
  if (!globe || globeFailed) {
    showGlobeFallback(new Error('WebGL unavailable'));
    return;
  }
  try {
    await globe.init();
    if (globeFailed || !globe.earthReady) {
      showGlobeFallback(new Error('Earth textures did not load'));
      return;
    }
    globe.setCenters(centers);
    if (!globeFailed) {
      app.classList.remove('is-loading');
      app.classList.add('is-ready');
      syncAutoRotateUi();
    }
  } catch (error) {
    showGlobeFallback(error);
  }
})();
