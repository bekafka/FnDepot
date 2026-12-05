/* DOM 小工具：只做三件事——建元素、塞子节点、生成图标标记 */

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value === true ? '' : value);
  }
  return append(node, children);
}

export function append(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function clear(node) {
  node.replaceChildren();
  return node;
}

/**
 * 浮层菜单防「把页面撑高」：下方空间不够就挂到触发器上方（加 is-up）
 * 只在真浏览器里算，冒烟测试的 DOM 替身没有布局，会直接跳过。
 */
export function flipMenu(menu, trigger) {
  if (!menu || !trigger || typeof window === 'undefined') return;
  if (typeof trigger.getBoundingClientRect !== 'function' || typeof window.innerHeight !== 'number') return;
  const rect = trigger.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom;
  const above = rect.top;
  menu.classList.toggle('is-up', below < 200 && above > below);
}
