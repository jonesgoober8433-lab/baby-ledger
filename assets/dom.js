// 畫面小工具。所有文字都走文字節點（等同 textContent），不用 innerHTML。

/** h('button', {class:'btn', onclick}, '文字', 子元素…)；null/false 的子元素會略過 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value != null) el.setAttribute(key, value);
  }
  el.append(...children.flat().filter(c => c != null && c !== false));
  return el;
}

/** 一句話分成幾段，換行只會換在段落之間（避免孤字） */
export const phrases = (...parts) => parts.map(p => h('span', {class: 'ph'}, p));

export const userLabel = member => member.number ? `${member.number} 用戶` : '新用戶';

/** localStorage 在無痕模式可能丟錯，一律包起來 */
export const local = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
  remove(key) { try { localStorage.removeItem(key); } catch {} },
};

export function themeButton() {
  const isDark = () => (document.documentElement.dataset.theme
    || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const button = h('button', {type: 'button', class: 'icon-btn'});
  const paint = () => {
    button.textContent = isDark() ? '☀️' : '🌙';
    button.setAttribute('aria-label', isDark() ? '切換成淺色' : '切換成深色');
  };
  button.addEventListener('click', () => {
    const theme = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    local.set('ledger-theme', theme);
    paint();
  });
  paint();
  return button;
}
