import {
  afterNextRender,
  afterRenderEffect,
  viewChild,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideLink2,
  lucideMail,
  lucidePause,
  lucidePenLine,
  lucidePlay,
  lucideRotateCcw,
  lucideTable2,
} from '@ng-icons/lucide';

import { createEmailDemo } from './agent-script';
import { HomeMotion } from './home-motion';

const steps = [
  {
    label: 'Rewrite the opening',
    icon: 'lucidePenLine',
    reply: 'I’ll start with what you loved about Sam’s sketches.',
  },
  {
    label: 'Organize the deadlines',
    icon: 'lucideTable2',
    reply: 'I’ll give each deadline its own row so Sam can scan the schedule.',
  },
  {
    label: 'Link the engraving',
    icon: 'lucideLink2',
    reply:
      'I’ll link the engraving so Sam can open it directly from the email.',
  },
] as const;

@Component({
  selector: 'app-agent-demo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgIcon],
  providers: [
    provideIcons({
      lucideCheck,
      lucideLink2,
      lucideMail,
      lucidePause,
      lucidePenLine,
      lucidePlay,
      lucideRotateCcw,
      lucideTable2,
    }),
  ],
  // Scope the stylesheet at the host so the serialized email inherits it.
  encapsulation: ViewEncapsulation.None,
  styleUrl: './agent-demo.css',
  template: `
    <div class="session" [class.running]="playing()">
      <div class="chat">
        <div class="heading">
          <svg
            width="26"
            height="26"
            viewBox="-16 -16 32 32"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            @for (angle of petals; track angle) {
              <ellipse
                rx="6"
                ry="14"
                [attr.transform]="'rotate(' + angle + ')'"
              />
            }
          </svg>
          AI assistant
          <span>Simulation</span>
        </div>
        <p class="prompt">
          Make this email warmer, put the deadlines in a table and link the
          engraving.
        </p>
        <div class="answer">
          <p>
            {{
              finished()
                ? 'All three edits are in. I kept your sign-off just as you wrote it.'
                : steps[current()].reply
            }}
          </p>
        </div>
        <div class="actions" role="group" aria-label="Inspect an edit">
          @for (step of steps; track step.label; let i = $index) {
            <button
              type="button"
              class="step"
              [class.done]="i < editCount()"
              [class.current]="current() === i && !finished()"
              (click)="inspect(i)"
              [attr.aria-label]="'Show edit ' + (i + 1) + ' — ' + step.label"
            >
              <ng-icon [name]="step.icon" size="16" aria-hidden="true" />
              {{ step.label }}
              @if (i < editCount()) {
                <ng-icon name="lucideCheck" aria-hidden="true" size="15" />
              } @else if (current() === i) {
                <span class="typing" aria-hidden="true">•••</span>
              }
            </button>
          }
        </div>
        <div class="player">
          <button
            type="button"
            class="control"
            (click)="toggle()"
            [attr.aria-label]="control() + ' demo'"
            [title]="control() + ' demo'"
          >
            <ng-icon
              [name]="
                finished()
                  ? 'lucideRotateCcw'
                  : playing()
                    ? 'lucidePause'
                    : 'lucidePlay'
              "
              aria-hidden="true"
              size="16"
            />
          </button>
          <div class="progress" aria-hidden="true">
            @for (tick of ticks; track tick) {
              <span
                [class.filled]="tick < frame()"
                [class.active]="tick === frame()"
                (animationend)="advance(tick)"
              ></span>
            }
          </div>
          <span class="counter">{{
            finished() ? 'Done' : '0' + (current() + 1) + ' / 03'
          }}</span>
        </div>
      </div>

      <article aria-label="Read-only email preview">
        <div class="heading">
          <ng-icon name="lucideMail" size="18" aria-hidden="true" />
          Email draft
          <div class="compare" role="group" aria-label="Compare drafts">
            <button
              type="button"
              [attr.aria-pressed]="frame() === 0"
              (click)="seek(0)"
            >
              Original
            </button>
            <button
              type="button"
              [attr.aria-pressed]="editCount() === steps.length"
              (click)="seek(end)"
            >
              Result
            </button>
          </div>
        </div>
        <div class="envelope">
          <div class="stamp" aria-hidden="true">
            <img
              src="/hoopoes.webp"
              alt=""
              width="58"
              height="53"
              loading="lazy"
            />
            <svg
              viewBox="0 0 86 36"
              width="86"
              height="36"
              stroke="currentColor"
              fill="none"
            >
              @for (offset of [0, 6, 12, 18]; track offset) {
                <path
                  [attr.transform]="'translate(0 ' + offset + ')'"
                  d="M1 8Q11 2 22 8T43 8T64 8T85 8"
                />
              }
            </svg>
          </div>
          <dl>
            <dt>To</dt>
            <dd>Sam Rivera</dd>
            <dt>Subject</dt>
            <dd>The spring issue cover</dd>
          </dl>
        </div>
        <div
          #preview
          class="letter site-document"
          [innerHTML]="email.html()"
        ></div>
      </article>
      <span class="sr-only" role="status">{{
        finished() ? 'All edits applied' : steps[current()].label
      }}</span>
    </div>
  `,
})
export class AgentDemo {
  protected readonly steps = steps;
  protected readonly petals = [0, 30, 60, 90, 120, 150];
  // Each step has two beats. Spotlight the target, then reveal the edit.
  protected readonly ticks = steps.flatMap((_, i) => [i * 2, i * 2 + 1]);
  protected readonly end = this.ticks.length;
  protected readonly email = createEmailDemo();
  private readonly preview =
    viewChild.required<ElementRef<HTMLElement>>('preview');
  private readonly motion = inject(HomeMotion);
  protected readonly frame = signal(0);
  private readonly paused = linkedSignal(() => !this.motion.enabled());
  private readonly visible = signal(false);
  private readonly onScreen = signal(false);
  protected readonly current = computed(() =>
    Math.min(Math.floor(this.frame() / 2), steps.length - 1),
  );
  protected readonly editCount = computed(() => Math.ceil(this.frame() / 2));
  protected readonly finished = computed(() => this.frame() === this.end);
  protected readonly playing = computed(
    () =>
      !this.finished() && !this.paused() && this.visible() && this.onScreen(),
  );
  protected readonly control = computed(() =>
    this.finished() ? 'Replay' : this.playing() ? 'Pause' : 'Play',
  );

  constructor() {
    const host = inject(ElementRef<HTMLElement>);
    const destroy = inject(DestroyRef);
    destroy.onDestroy(this.email.destroy);
    if (!this.motion.enabled()) this.show(this.end);

    // Style only the host's read-only output, never the editable DOM. An edit
    // is highlighted only after Qalma has accepted the corresponding command.
    afterRenderEffect((onCleanup) => {
      if (!this.playing()) return;
      const block = this.preview().nativeElement.children.item(
        this.email.blockAt(this.current()),
      );
      const state = this.frame() % 2 === 0 ? 'agent-target' : 'agent-change';
      block?.classList.add(state);
      onCleanup(() => block?.classList.remove(state));
    });

    afterNextRender(() => {
      const sync = () => this.visible.set(!document.hidden);
      sync();
      const observer = new IntersectionObserver(
        ([entry]) => {
          const visibleHeight = entry.intersectionRect.height;
          const possibleHeight = Math.min(
            entry.boundingClientRect.height,
            window.innerHeight,
          );
          this.onScreen.set(
            entry.isIntersecting && visibleHeight >= possibleHeight * 0.5,
          );
        },
        { threshold: [0, 0.2, 0.3, 0.4, 0.5, 0.7] },
      );
      observer.observe(host.nativeElement);
      document.addEventListener('visibilitychange', sync);
      destroy.onDestroy(() => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', sync);
      });
    });
  }

  private show(frame: number): void {
    if (this.email.applyThrough(Math.ceil(frame / 2))) {
      this.frame.set(frame);
    } else {
      this.paused.set(true);
    }
  }

  protected toggle(): void {
    this.paused.set(this.playing());
    if (this.finished()) this.show(0);
  }

  protected seek(frame: number): void {
    this.paused.set(true);
    this.show(frame);
  }

  protected inspect(step: number): void {
    this.seek(step === steps.length - 1 ? this.end : 2 * step + 1);
  }

  protected advance(tick: number): void {
    if (tick === this.frame() && this.playing()) {
      this.show(tick + 1);
    }
  }
}
