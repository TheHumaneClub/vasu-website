// Entrypoint for index4.html — mounts sunlit ambient light + 3-Box interactive Vasu audio demo.
import './sunlightBackground';
import './styles/demo.css';
import { ThreeBoxVasuDemo } from './demo/threeBoxDemo';

function mount(): void {
  const host = document.querySelector<HTMLElement>('[data-vasu-three-box]');
  if (!host) return;
  new ThreeBoxVasuDemo(host);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
