import { ViewportScroller } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowUpRight, lucideX } from '@ng-icons/lucide';
import { simpleGithub } from '@ng-icons/simple-icons';

import { DocsSearch } from '../components/docs-search';
import { Hero } from '../components/hero';
import { ThemeToggle } from '../components/theme-toggle';
import { AgentDemo } from '../home/agent-demo';
import { HomeDemo } from '../home/home-demo';
import { Playground } from '../playground/playground';
import { PosthogService } from '../services/posthog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-home',
  imports: [
    AgentDemo,
    DocsSearch,
    Hero,
    HomeDemo,
    NgIcon,
    Playground,
    RouterLink,
    ThemeToggle,
  ],
  providers: [provideIcons({ lucideArrowUpRight, lucideX, simpleGithub })],
  styleUrl: '../home/home.css',
  template: `
    <header>
      <div class="frame bar">
        <a routerLink="/" class="site-wordmark" aria-label="Qalma home">
          <img
            src="/qalma-mark-light.svg"
            class="dark:hidden"
            alt=""
            width="30"
            height="30"
          />
          <img
            src="/qalma-mark-dark.svg"
            class="hidden dark:block"
            alt=""
            width="30"
            height="30"
          />
          Qalma
        </a>
        <nav aria-label="Main">
          <a routerLink="/docs/introduction">Docs</a>
          <a routerLink="/kit">UI Kit</a>
          <a routerLink="/examples">Examples</a>
          <a routerLink="/" fragment="agent" queryParamsHandling="preserve"
            >AI demo</a
          >
          <a
            routerLink="/"
            fragment="playground"
            queryParamsHandling="preserve"
            (click)="showPlayground() && scroller.scrollToAnchor('playground')"
            >Playground</a
          >
        </nav>
        <app-docs-search [compact]="true" />
        <a
          href="https://github.com/cdskill/qalma"
          class="github"
          aria-label="GitHub repository"
          (click)="trackGithub()"
        >
          <ng-icon name="simpleGithub" aria-hidden="true" size="18" />
        </a>
        <app-theme-toggle />
      </div>
    </header>
    <main class="frame">
      <app-hero [editing]="editing()" />
      <div (focusin)="editing.set(true)" (focusout)="editing.set(false)">
        <app-home-demo tabindex="-1" />
      </div>
      <section id="agent" tabindex="-1" aria-labelledby="agent-title">
        <div class="agent-intro">
          <h2 id="agent-title">Give your agent <em>a pen.</em></h2>
          <div class="agent-links">
            <a routerLink="/docs/ag-ui"
              >AG-UI guide
              <ng-icon name="lucideArrowUpRight" aria-hidden="true" size="16" />
            </a>
            <a routerLink="/docs/targeted-edits"
              >Explore the API
              <ng-icon name="lucideArrowUpRight" aria-hidden="true" size="16"
            /></a>
          </div>
        </div>
        @defer (on viewport) {
          <app-agent-demo />
        } @placeholder {
          <div class="agent-placeholder" aria-busy="true">
            Loading the writing demo…
          </div>
        } @error {
          <p role="alert">
            The writing demo could not load. Reload the page to try again.
          </p>
        }
      </section>
      <div (focusin)="editing.set(true)" (focusout)="editing.set(false)">
        <section
          id="playground"
          [hidden]="!showPlayground()"
          tabindex="-1"
          aria-label="Full playground"
        >
          <div class="flex items-center justify-between py-4">
            <h2 class="text-xl font-semibold">Playground</h2>
            <a routerLink="/" fragment="examples" queryParamsHandling="preserve"
              >Back to examples</a
            >
          </div>
          <!-- Load once, then hide the mounted editor to keep its undo history. -->
          @defer (when showPlayground()) {
            <app-playground />
          } @placeholder {
            <div role="status" class="min-h-96">Loading editor…</div>
          }
        </section>
      </div>
    </main>
    <footer class="frame">
      <span>
        Built on <a href="https://prosemirror.net/">ProseMirror</a> ·
        <a routerLink="/docs/quick-start">Quick start</a> ·
        <a routerLink="/docs/comparison">Compare editors</a> ·
        <a routerLink="/docs/bundle-size">Bundle size</a>
      </span>
      <button
        type="button"
        aria-controls="playground"
        [attr.aria-expanded]="showPlayground()"
        (click)="togglePlayground()"
      >
        {{ showPlayground() ? 'Close playground' : 'Open playground' }}
        <ng-icon
          [name]="showPlayground() ? 'lucideX' : 'lucideArrowUpRight'"
          aria-hidden="true"
        />
      </button>
    </footer>
  `,
})
export default class HomeComponent {
  private readonly analytics = inject(PosthogService);
  private readonly router = inject(Router);
  private readonly fragment = toSignal(inject(ActivatedRoute).fragment);
  protected readonly scroller = inject(ViewportScroller);
  protected readonly editing = signal(false);
  protected readonly showPlayground = computed(
    () => this.fragment() === 'playground',
  );

  constructor() {
    afterRenderEffect(() => {
      const target = this.fragment();
      if (
        target === 'playground' ||
        target === 'examples' ||
        target === 'agent'
      ) {
        this.scroller.scrollToAnchor(target);
      }
    });
  }

  protected togglePlayground(): void {
    void this.router.navigate([], {
      fragment: this.showPlayground() ? undefined : 'playground',
      queryParamsHandling: 'preserve',
      replaceUrl: true,
    });
  }

  protected trackGithub(): void {
    this.analytics.posthog.capture('github_link_clicked');
  }
}
