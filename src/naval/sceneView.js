// Only the active orbital scene loads a HUD. Players can arrive via a room snapshot without opening Nave.
export function bindNavalScene({ store, network, canvas, viewport, notify, loadScreen = () => import('./screen.js') }) {
  let selected = null;
  let generation = 0;
  let view = null;
  let retry = null;

  function clearView() {
    view?.dispose();
    view = null;
    retry?.remove();
    retry = null;
  }

  function sync() {
    const map = store.getActiveMap();
    const next = map?.naval ? JSON.stringify([store.state.campaignId, map.id]) : null;
    if (next === selected) return;
    selected = next;
    const pending = ++generation;
    clearView();
    if (!next) {
      canvas.canvas.inert = false;
      canvas.startLoop();
      return;
    }
    canvas.canvas.inert = true;
    canvas.stopLoop();
    canvas.cancelSceneInput();
    // An image finishing after the switch must not pan the orbital view or report the old map as loaded.
    if (!canvas.isMapLoaded) canvas.currentMapKey = null;
    loadScreen().then(({ mountNavalScreen }) => {
      if (generation === pending) view = mountNavalScreen(viewport, store, network);
    }).catch(error => {
      if (generation !== pending) return;
      notify(error.message, 'error');
      retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'hud-btn hud-btn-primary';
      retry.textContent = 'Reintentar vista espacial';
      (viewport.querySelector('.map-safe-area') || viewport).append(retry);
      retry.onclick = () => { selected = null; sync(); };
    });
  }
  const unsubscribe = store.subscribe((_state, keys) => {
    if (keys.some(key => ['maps','activeMapId','campaignId'].includes(key))) sync();
  });
  sync();
  return () => {
    unsubscribe();
    generation++;
    clearView();
    if (selected) {
      canvas.canvas.inert = false;
      canvas.startLoop();
    }
  };
}
