const platform = navigator.userAgentData?.platform || navigator.platform;
if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) {
  const id = /Win/i.test(platform) ? 'windows' : /Mac/i.test(platform) ? 'mac' : /Linux/i.test(platform) ? 'linux' : '';
  document.getElementById(id)?.classList.add('current');
}
const toggle = document.getElementById('language');
const labels = Array.from(document.querySelectorAll('[data-en]'), node => [node, node.textContent]);
function language(en) {
  document.documentElement.lang = en ? 'en-US' : 'pt-BR';
  toggle.textContent = en ? 'Português' : 'English';
  for (const [node, pt] of labels) node.textContent = en ? node.dataset.en : pt;
}
try { language(localStorage.getItem('neurodrive-language') === 'en-US'); } catch {}
toggle.onclick = () => language(document.documentElement.lang === 'pt-BR');
