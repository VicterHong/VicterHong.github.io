// An opt-in demo stays in this tab. Brand names never enter a URL or the API.
const storageKey = 'vivastic-studio-preview';
const normalize = value => (value || '').slice(0, 12).replace(/\s+/g, ' ').trim();

export function studioBrand() {
  try { return normalize(sessionStorage.getItem(storageKey)); }
  catch { return ''; }
}

export function initPreview() {
  const name = document.getElementById('demoName');
  const type = document.getElementById('demoWord');
  const launch = document.getElementById('launchStudio');
  const status = document.getElementById('demoStatus');
  name.value = studioBrand();
  function update() {
    const brand = normalize(name.value);
    type.textContent = brand || 'AURA';
    type.parentNode.style.fontSize = Math.min(20, 91 / ((brand.length || 4) * .88 + 1.65)) + 'cqw';
    try {
      if (brand) sessionStorage.setItem(storageKey, brand);
      else sessionStorage.removeItem(storageKey);
    } catch {
      status.textContent = 'Penyimpanan tab tidak tersedia. Demo akan memakai nama AURA.';
      launch.href = '/home#aura';
    }
  }
  name.addEventListener('input', update);
  update();
}
