import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

// Cubic control points from qalma-mark-light.svg, in its original 24-unit space.
// Each feather pivots around its root. The grid stays in document coordinates.
const feathers = [
  {
    points: [
      [10.8, 11.2],
      [9.3, 8.8],
      [7.7, 6.9],
      [5.8, 5.4],
    ],
    spread: -12,
    fold: 3,
  },
  {
    points: [
      [12.4, 10.4],
      [11.7, 7.9],
      [11, 5.6],
      [9.9, 3.4],
    ],
    spread: -5,
    fold: 9,
  },
  {
    points: [
      [14, 10.2],
      [14.1, 7.7],
      [14.4, 5.2],
      [14.9, 2.8],
    ],
    spread: 4,
    fold: 15,
  },
  {
    points: [
      [15.6, 10.8],
      [16.5, 8.6],
      [17.6, 6.5],
      [18.8, 4.6],
    ],
    spread: 13,
    fold: 21,
  },
] as const;

const preference = 'qalma-hoopoe-motion';

@Component({
  selector: 'app-hoopoe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hoopoe.css',
  template: `
    @let pose = frame();
    <svg aria-hidden="true" viewBox="-5 -3 38 29" fill="none">
      <defs>
        <g
          id="hoopoe-mark"
          stroke="var(--bird,var(--foreground))"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path [attr.d]="pose.neck" />
          <g [attr.transform]="pose.head">
            <g stroke="var(--plume,var(--accent))">
              @for (f of feathers; track $index) {
                <path
                  [attr.d]="f.path"
                  [attr.transform]="pose.plumes[$index]"
                />
              }
            </g>
            <path
              d="M11.1 12.7c2-1.3 4.5-1.4 6.5-.3M17.6 12.6c1.5-.2 3-.5 4.4-.9M18.1 14.2c1.5-.4 2.8-1.1 3.9-2.5M18.1 14.2c-1 1.6-2.8 2.6-5 2.6-1.4 0-2.7-.4-3.8-1.2M14.7 12.9h.01"
            />
          </g>
        </g>
      </defs>
      <g stroke="currentColor">
        <path
          stroke-width=".057"
          opacity=".24"
          stroke-dasharray=".22 .32"
          d="M-5 1.8H33M-5 21H33M4.8 -3V26M23 -3V26M-5 11.7H33M14.7 -3V26"
        />
        <path
          stroke-width=".088"
          opacity=".64"
          d="M4.37 1.8h.86m-.43-.43v.86M22.57 1.8h.86m-.43-.43v.86M4.37 21h.86m-.43-.43v.86M22.57 21h.86m-.43-.43v.86"
        />
      </g>
      <use href="#hoopoe-mark" stroke-width="2.13" opacity=".68" />
      <use href="#hoopoe-mark" stroke-width="2" />
      <use href="#hoopoe-mark" class="cut" stroke-width="1.96" />
      <use href="#hoopoe-mark" stroke-width=".106" />
      <g fill="var(--background)" stroke="currentColor" stroke-width=".09">
        <path stroke-width=".065" opacity=".66" d="M6.7 20L7.2 16.8" />
        <rect x="6.51" y="19.81" width=".38" height=".38" />
        <circle cx="7.2" cy="16.8" r=".14" />
        <g [attr.transform]="pose.head">
          @for (f of feathers; track $index) {
            <g stroke="var(--accent)" [attr.transform]="pose.plumes[$index]">
              <path [attr.d]="f.handles" stroke-width=".065" opacity=".66" />
              @for (point of f.points; track $index) {
                @if ($first || $last) {
                  <rect
                    [attr.x]="point[0] - 0.19"
                    [attr.y]="point[1] - 0.19"
                    width=".38"
                    height=".38"
                  />
                } @else {
                  <circle [attr.cx]="point[0]" [attr.cy]="point[1]" r=".14" />
                }
              }
            </g>
          }
          <path
            stroke-width=".065"
            opacity=".66"
            d="M8.7 14.2L11.1 12.7L13.1 11.4M15.6 11.3L17.6 12.4M18.1 14.2L17.1 15.8M15.3 16.8H13.1"
          />
          @for (p of anchors; track $index) {
            <rect
              [attr.x]="p[0] - 0.19"
              [attr.y]="p[1] - 0.19"
              width=".38"
              height=".38"
            />
          }
          @for (p of handles; track $index) {
            <circle [attr.cx]="p[0]" [attr.cy]="p[1]" r=".14" />
          }
          <ellipse
            cx="14.7"
            cy="12.9"
            rx=".42"
            [attr.ry]="pose.eye"
            fill="currentColor"
            stroke="none"
          />
        </g>
      </g>
    </svg>
    <button
      type="button"
      role="switch"
      aria-label="Motion"
      [attr.aria-checked]="enabled()"
      (click)="toggle()"
    >
      Motion <span aria-hidden="true"></span>
    </button>
  `,
})
export class Hoopoe {
  readonly editing = input(false);
  protected readonly feathers = feathers.map(({ points }) => {
    const [a, b, c, d] = points;
    return {
      points,
      path: `M${a}C${b} ${c} ${d}`,
      handles: `M${a}L${b}M${c}L${d}`,
    };
  });
  protected readonly anchors = [
    [11.1, 12.7],
    [17.6, 12.4],
    [22, 11.7],
    [18.1, 14.2],
    [13.1, 16.8],
  ];
  protected readonly handles = [
    [8.7, 14.2],
    [13.1, 11.4],
    [15.6, 11.3],
    [17.1, 15.8],
    [15.3, 16.8],
  ];
  protected readonly enabled = signal(false);
  private readonly visible = signal(false);
  private readonly inView = signal(false);
  private readonly time = signal(0);
  protected readonly frame = computed(() => poseAt(this.time()));

  constructor() {
    const host = inject(ElementRef<HTMLElement>);
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      const syncPreference = () => {
        let off = false;
        try {
          off = localStorage.getItem(preference) === 'off';
        } catch {
          /* Storage is optional. */
        }
        this.enabled.set(!reduced.matches && !off);
      };
      const syncVisibility = () => this.visible.set(!document.hidden);
      const observer = new IntersectionObserver(([entry]) =>
        this.inView.set(entry.isIntersecting),
      );
      observer.observe(host.nativeElement);
      syncPreference();
      syncVisibility();
      document.addEventListener('visibilitychange', syncVisibility);
      reduced.addEventListener('change', syncPreference);
      destroy.onDestroy(() => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', syncVisibility);
        reduced.removeEventListener('change', syncPreference);
      });
    });

    effect((onCleanup) => {
      if (
        !this.enabled() ||
        !this.inView() ||
        !this.visible() ||
        this.editing()
      )
        return;
      // Only request frames during gestures. Sleep through the long rests.
      const start = performance.now();
      let timer: number;
      let frame: number;
      const tick = (now: number) => {
        const t = ((now - start) / 1000) % 14;
        const next =
          t < 0.36 ? 0.36 : t > 9.14 ? 14.36 : t > 3.54 && t < 7.26 ? 7.26 : 0;
        if (next) {
          this.time.set(0);
          timer = window.setTimeout(
            () => (frame = requestAnimationFrame(tick)),
            (next - t) * 1000,
          );
        } else {
          this.time.set(t);
          frame = requestAnimationFrame(tick);
        }
      };
      tick(start);
      onCleanup(() => {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        this.time.set(0);
      });
    });
  }

  protected toggle(): void {
    this.enabled.update((value) => !value);
    try {
      localStorage.setItem(preference, this.enabled() ? 'on' : 'off');
    } catch {
      /* Private browsing. */
    }
  }
}

function ease(value: number): number {
  const x = Math.max(0, Math.min(1, value));
  return x * x * x * (10 + x * (6 * x - 15));
}

function pulse(
  t: number,
  start: number,
  peak: number,
  release: number,
  end: number,
): number {
  return (
    ease((t - start) / (peak - start)) - ease((t - release) / (end - release))
  );
}

function poseAt(t: number) {
  const tuck = pulse(t, 0.36, 0.83, 0.9, 1.34);
  const lift = pulse(t, 0.89, 1.36, 2.24, 3.54);
  const dip = pulse(t, 7.26, 7.75, 8.35, 9.12);
  const turn =
    4 * tuck - 7.5 * lift + 1.35 * pulse(t, 1.22, 1.53, 1.72, 2.14) + 6.6 * dip;
  const dx = 0.08 * tuck + 0.16 * dip;
  const dy = 0.19 * tuck - 0.22 * lift + 0.23 * dip;
  const blink =
    pulse(t, 0.67, 0.747, 0.764, 0.86) +
    pulse(t, 2.85, 2.92, 2.937, 3.04) +
    pulse(t, 7.3, 7.38, 7.39, 7.48);
  const plumes = feathers.map(({ points, spread, fold }, i) => {
    const u = t - 0.037 * i;
    const fan =
      pulse(u, 0.98, 1.55, 2.03, 3.15) + 0.12 * pulse(u, 1.28, 1.5, 1.55, 1.94);
    const lower =
      pulse(u, 0.36, 0.89, 0.93, 1.35) +
      0.62 * pulse(u, 7.34, 7.91, 8.39, 9.14);
    return `rotate(${spread * fan - fold * lower} ${points[0]})`;
  });

  // The head moves as a unit. Only the upper tangent of the neck follows it.
  const angle = (turn * Math.PI) / 180;
  function project(x: number, y: number) {
    return [
      12.4 + dx + (x - 12.4) * Math.cos(angle) - (y - 14.4) * Math.sin(angle),
      14.4 + dy + (x - 12.4) * Math.sin(angle) + (y - 14.4) * Math.cos(angle),
    ];
  }
  return {
    plumes,
    eye: 0.42 * (1 - 0.84 * blink),
    head: `translate(${dx} ${dy}) rotate(${turn} 12.4 14.4)`,
    neck: `M6.7 20C7.2 16.8 ${project(8.7, 14.2)} ${project(11.1, 12.7)}`,
  };
}
