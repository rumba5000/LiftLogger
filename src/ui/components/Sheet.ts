/** Bottom sheet (finish summary, plates, exercise pages). */
import { $, paint } from '../app';

export function openSheet(content: unknown) {
  const s = $('sheet');
  paint($('sheetIn'), content);
  s.hidden = false;
  s.style.display = 'flex';
  $('sheetIn').scrollTop = 0;
}
export function closeSheet() {
  $('sheet').hidden = true;
  $('sheet').style.display = 'none';
}
export function initSheet() {
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement;
    if (t.id === 'sheet' || t.closest('#sheetX')) closeSheet();
  });
}
