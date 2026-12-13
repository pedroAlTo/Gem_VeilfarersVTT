import { escapeHTML } from '../ui.js';
import { SHIP_MODELS, visibleModel } from './shipCatalog.js';

export function modelOptions(value) {
  const current = visibleModel(value);
  return Object.entries(SHIP_MODELS).map(([id,m]) =>
    `<option value="${id}"${id===current?' selected':''}>${escapeHTML(m.label)}</option>`).join('');
}
