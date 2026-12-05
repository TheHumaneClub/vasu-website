// Lightweight mount module for embedding the 3-Box interactive audio demo on any page.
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
