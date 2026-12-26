// Handbuch: Version, Nummerierung, Inhaltsverzeichnis – © 2026 Maximilian Baumbach
import { APP_VERSION } from '../js/version.js';
document.querySelectorAll('.ver').forEach(e => { e.textContent = e.tagName === 'TD' ? APP_VERSION : 'Version ' + APP_VERSION; });
const d = document.getElementById('docDate'); if (d) d.textContent = document.documentElement.dataset.date || new Date().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
if (/[?&]pdf/.test(location.search)) document.body.classList.add('pdf');
const toc = document.getElementById('tocList');
let c2 = 0, c3 = 0, k = 0;
const pages = window.__tocPages || {};
for (const h of document.querySelectorAll('#doc h2, #doc h3')) {
  if (!h.id) h.id = 'h' + (++k);
  let num;
  if (h.tagName === 'H2') { c2++; c3 = 0; num = `${c2}`; } else { c3++; num = `${c2}.${c3}`; }
  h.insertAdjacentHTML('afterbegin', `<span class="num">${num}</span>`);
  const li = document.createElement('li'); li.className = h.tagName === 'H2' ? 'l2' : 'l3';
  li.innerHTML = `<span class="num">${num}</span><a href="#${h.id}">${h.textContent.replace(num, '').trim()}</a><span class="dots"></span><span class="pg" data-for="${h.id}">${pages[h.id] || ''}</span>`;
  toc.appendChild(li);
}
window.__tocReady = true;
