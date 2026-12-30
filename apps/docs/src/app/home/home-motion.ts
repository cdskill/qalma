import {
  afterNextRender,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';

// Keep the existing home page preference when extending it to the demo.
const preference = 'qalma-hoopoe-motion';

@Injectable({ providedIn: 'root' })
export class HomeMotion {
  readonly enabled = signal(false);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      const sync = () => {
        let off = false;
        try {
          off = localStorage.getItem(preference) === 'off';
        } catch {
          /* Storage is optional. */
        }
        this.enabled.set(!reduced.matches && !off);
      };
      sync();
      reduced.addEventListener('change', sync);
      destroy.onDestroy(() => reduced.removeEventListener('change', sync));
    });
  }

  toggle() {
    this.enabled.update((value) => !value);
    try {
      localStorage.setItem(preference, this.enabled() ? 'on' : 'off');
    } catch {
      /* Storage is optional. */
    }
  }
}
