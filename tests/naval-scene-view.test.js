import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bindNavalScene } from '../src/naval/sceneView.js';
import { renderLoopMethods } from '../src/canvas/renderLoop.js';

test('el render terrestre tiene como máximo un fotograma pendiente y se puede detener durante el propio dibujo', t => {
  const previous = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame];
  t.after(() => {
    for (const [index, key] of ['requestAnimationFrame','cancelAnimationFrame'].entries()) {
      if (previous[index]) globalThis[key] = previous[index];
      else delete globalThis[key];
    }
  });
  const frames = new Map();
  let number = 0;
  globalThis.requestAnimationFrame = callback => { frames.set(++number, callback); return number; };
  globalThis.cancelAnimationFrame = frame => { frames.delete(frame); };
  const canvas = { ...renderLoopMethods, animFrameId: null, render() { this.stopLoop(); } };
  canvas.startLoop();
  canvas.startLoop();
  assert.equal(frames.size, 1);
  const frame = canvas.animFrameId;
  const callback = frames.get(frame);
  frames.delete(frame);
  callback(performance.now());
  assert.equal(canvas.animFrameId, null);
  assert.equal(frames.size, 0);
  canvas.startLoop();
  assert.equal(frames.size, 1);
  canvas.stopLoop();
  canvas.stopLoop();
  assert.equal(frames.size, 0);
});

test('solo la escena naval vigente puede montar su vista, incluso al reabrir el mismo mapa o campaña', async () => {
  const dom = new JSDOM('<section><canvas></canvas></section>');
  const viewport = dom.window.document.querySelector('section');
  const loads = [], events = [];
  let map = { id: 'ground' }, listener;
  const store = {
    state: { campaignId: 'A' },
    getActiveMap: () => map,
    subscribe(cb) { listener = cb; return () => { listener = null; }; },
  };
  const canvas = {
    canvas: viewport.firstElementChild, isMapLoaded: false, currentMapKey: 'ground image',
    startLoop() { events.push('start'); }, stopLoop() { events.push('stop'); }, cancelSceneInput() { events.push('cancel drag'); },
  };
  const bind = bindNavalScene({ store, viewport, network: {}, canvas, notify: assert.fail,
    loadScreen: () => new Promise(resolve => loads.push(resolve)) });
  const active = (id, naval, campaign = 'A') => {
    map = { id, naval }; store.state.campaignId = campaign; listener({},['activeMapId','maps','campaignId']);
  };
  const screen = { mountNavalScreen() { events.push('HUD'); return { dispose: () => events.push('dispose HUD') }; } };
  assert.deepEqual(events,[]);
  active('orbit',true);
  assert.equal(canvas.canvas.inert,true);
  assert.equal(canvas.currentMapKey,null);
  listener({},['tokens']); listener({},['maps']);
  assert.equal(loads.length,1);
  active('ground',false);
  assert.equal(canvas.canvas.inert,false);
  active('orbit',true);
  loads[0](screen); await Promise.resolve();
  assert.equal(events.includes('HUD'),false);
  loads[1](screen); await Promise.resolve();
  active('orbit',true,'B');
  assert.equal(events.at(-3),'dispose HUD');
  loads[2](screen); await Promise.resolve();
  active('ground',false,'B');
  assert.deepEqual(events.filter(e => e === 'start'),['start','start']);
  assert.equal(events.filter(e => e === 'HUD').length,2);
  assert.equal(events.filter(e => e === 'dispose HUD').length,2);
  bind(); assert.equal(listener,null);
  dom.window.close();
});
