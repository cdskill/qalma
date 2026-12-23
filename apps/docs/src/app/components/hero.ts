import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowRight } from '@ng-icons/lucide';

import { Hoopoe } from '../home/hoopoe';
import { PosthogService } from '../services/posthog.service';
import { DocsCopyButton } from './docs-copy-button';

@Component({
  selector: 'app-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DocsCopyButton, Hoopoe, NgIcon, RouterLink],
  providers: [provideIcons({ lucideArrowRight })],
  styleUrl: '../home/hero.css',
  template: `
    <h1>
      Rich text <br class="phone" />editing <br class="wide" />for
      <br class="phone" />Angular.
    </h1>
    <app-hoopoe [editing]="editing()" />
    <p>
      Qalma is a headless Angular rich text editor built on ProseMirror. Pick
      your plugins and build the toolbar in your own template.
    </p>
    <div class="start">
      <a routerLink="/docs/introduction" (click)="trackGetStarted()">
        Get started
        <ng-icon name="lucideArrowRight" aria-hidden="true" size="16" />
      </a>
      <app-docs-copy-button
        [text]="command"
        label="Copy install command"
        buttonClass="home-install"
        (copied)="trackCopied()"
      >
        <span aria-hidden="true">$</span><code>{{ command }}</code>
      </app-docs-copy-button>
    </div>
  `,
})
export class Hero {
  readonly editing = input(false);
  protected readonly command = 'npm i @qalma/editor';
  private readonly analytics = inject(PosthogService);
  protected trackGetStarted(): void {
    this.analytics.posthog.capture('get_started_clicked');
  }
  protected trackCopied(): void {
    this.analytics.posthog.capture('install_command_copied', {
      command: this.command,
      package_manager: 'npm',
      target: 'editor',
    });
  }
}
