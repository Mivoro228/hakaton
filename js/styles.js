import { api } from './api.js';
import { openSheet, toast, esc } from './ui.js';

export const STYLES = {
  business: { label: 'Деловой', emoji: '💼', description: 'Нейтрально, коротко, по делу.' },
  fun: { label: 'Весёлый', emoji: '😄', description: 'Легко, с эмодзи, без паники.' },
  loving: { label: 'Любящий / заботливый', emoji: '💙', description: 'Тёплая забота о человеке и близких.' },
};
export function getStyle() { return localStorage.getItem('km_style') || 'business'; }
export function setStyle(s) { localStorage.setItem('km_style', s); }
export function greeting(style, name) {
  const who = name || 'Александра';
  if (style === 'fun') return `Привет, ${who}! ❄️ Зимняя карта на связи — лёд не пройдёт незамеченным. Открой сводку и погнали делать зиму безопаснее!`;
  if (style === 'loving') return `Здравствуйте, ${who}. 💙 Берегите себя и близких: карта рядом, заметит гололёд, сосульки и риск схода снега. Спокойные подсказки уже включены.`;
  return `Здравствуйте, ${who}. Зимняя карта Ханты-Мансийска готова к работе: погода, тротуары, автодороги, крыши и сводка по осадкам.`;
}
export async function openStylesPanel({ name }) {
  const style = getStyle();
  openSheet(`<div class="sh-title">Стиль общения</div><div class="sh-sub">три варианта приветствия</div>
    <div class="style-cards">${Object.entries(STYLES).map(([k, v]) => `<button class="style-card ${k === style ? 'on' : ''}" data-s="${k}"><span class="em">${v.emoji}</span><b>${v.label}</b><small>${v.description}</small></button>`).join('')}</div>
    <div class="sh-title" style="font-size:15px;margin-top:14px">Пример приветствия</div><div class="note" id="greetPreview">${esc(greeting(style, name))}</div>`, null);
  const root = document.getElementById('sheetbody');
  async function preview(s) {
    const g = await api.greeting(s);
    root.querySelector('#greetPreview').textContent = g ? g.greeting : greeting(s, name);
  }
  preview(style);
  root.querySelectorAll('.style-card').forEach(b => b.onclick = () => {
    setStyle(b.dataset.s); root.querySelectorAll('.style-card').forEach(x => x.classList.toggle('on', x === b));
    preview(b.dataset.s); toast('Стиль: ' + STYLES[b.dataset.s].label);
  });
}
