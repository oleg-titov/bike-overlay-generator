import { state, dom } from '../state.js';
import { STYLES, hitWidget, drawFrame } from '../styles/registry.js';

export function getCanvasCoords(e) {
  const rect = dom.canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (dom.canvas.width / rect.width),
    y: (e.clientY - rect.top) * (dom.canvas.height / rect.height)
  };
}

export function initCanvasControls(onFileDrop) {
  dom.canvas.addEventListener('mousedown', (e) => {
    if (!state.trackPoints.length) return;
    const pt = getCanvasCoords(e);
    const style = STYLES[state.activeStyleId];
    if (style.resizeStart) {
      const rs = style.resizeStart(pt);
      if (rs) {
        state.resizing = rs;
        state.dragTarget = rs.id;
        dom.canvas.style.cursor = rs.cursor;
        e.preventDefault();
        return;
      }
    }
    const id = hitWidget(pt);
    if (!id) return;
    state.dragTarget = id;
    state.dragStart = { x: pt.x, y: pt.y, offset: { ...state.widgetState[id].offset } };
    dom.canvas.style.cursor = 'grabbing';
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    const style = STYLES[state.activeStyleId];
    if (state.resizing) {
      style.resizeMove(state.resizing, getCanvasCoords(e), e.altKey);
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
      return;
    }
    if (!state.dragTarget) {
      if (state.trackPoints.length) {
        const pt = getCanvasCoords(e);
        let cursor = hitWidget(pt) ? 'grab' : 'default';
        if (style.hover) cursor = style.hover(pt) || cursor;
        dom.canvas.style.cursor = cursor;
      }
      return;
    }
    const pt = getCanvasCoords(e);
    const w = state.widgetState[state.dragTarget];
    const unit = style.offsetUnit ? style.offsetUnit() : 1; // пикселей холста на единицу смещения
    let nx = state.dragStart.offset.x + (pt.x - state.dragStart.x) / unit;
    let ny = state.dragStart.offset.y + (pt.y - state.dragStart.y) / unit;
    if (style.snap && !e.altKey) {
      const sn = style.snap(state.dragTarget, { x: nx, y: ny });
      nx = sn.x; ny = sn.y;
    }
    if (style.clamp) { const cl = style.clamp(state.dragTarget, { x: nx, y: ny }); nx = cl.x; ny = cl.y; } // не даём уйти за границы кадра
    w.offset.x = nx;
    w.offset.y = ny;
    if (state.trackPoints.length > 0) drawFrame(state.currentIndex);
  });

  window.addEventListener('mouseup', () => {
    if (state.dragTarget || state.resizing) {
      state.dragTarget = null;
      state.resizing = null;
      dom.canvas.style.cursor = 'default';
      if (state.trackPoints.length > 0) drawFrame(state.currentIndex); // убрать подсветку/рамку карточки
    }
  });

  dom.previewContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    dom.previewContainer.classList.add('drag-over');
  });
  dom.previewContainer.addEventListener('dragleave', () => {
    dom.previewContainer.classList.remove('drag-over');
  });
  dom.previewContainer.addEventListener('drop', async (e) => {
    e.preventDefault();
    dom.previewContainer.classList.remove('drag-over');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file && onFileDrop) await onFileDrop(file);
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space') return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (dom.startBtn.disabled) return;
    e.preventDefault();
    dom.startBtn.click();
  });
}
