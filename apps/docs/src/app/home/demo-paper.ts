import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Sample } from './samples';

@Component({
  selector: 'app-demo-paper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (label()) {
      @case ('Email') {
        <div class="meta">To <span>Sam</span></div>
        <div class="meta">
          Subject <span>Illustration for the spring issue</span>
        </div>
      }
      @case ('Comment') {
        <div class="meta">Comment on <span>The morning visitor</span></div>
      }
    }
    <div class="paper" [class.site-document]="label() !== 'Comment'" [class.article]="label() === 'Article'">
      <div class="min-w-0">
        @if (label() === 'Article') {
          <div class="rubric">Field notes &nbsp; / &nbsp; 07 May</div>
        }
        <ng-content />
      </div>
      @if (label() === 'Article') {
        <figure>
          <img
            src="/hoopoes.webp"
            alt="Two hoopoes in the grass"
            width="364"
            height="334"
            loading="lazy"
            decoding="async"
            fetchpriority="low"
          />
          <figcaption>
            <a
              href="https://commons.wikimedia.org/wiki/File:EB1911_-_Hoopoe.jpg"
              title="Butterworth &amp; Heath, Encyclopædia Britannica, 1911"
              >Upupa epops, 1911</a
            >
          </figcaption>
        </figure>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .paper {
      display: grid;
      align-items: center;
      max-width: 930px;
      margin: auto;
      padding: 34px 5.7%;
    }
    .article {
      grid-template-columns: 65% 29%;
      justify-content: space-between;
    }
    .rubric {
      color: var(--accent);
      font: 11px/1.35 var(--font-mono);
      letter-spacing: 0.065em;
      text-transform: uppercase;
      margin-bottom: 12px;
    }
    figure {
      text-align: center;
    }
    img {
      width: 100%;
      max-width: 244px;
      margin: auto;
      mix-blend-mode: multiply;
      filter: contrast(1.13) sepia(0.25) brightness(1.08);
    }
    :host-context(.dark) img {
      filter: contrast(1.12) invert(1) sepia(0.46) brightness(0.9);
      mix-blend-mode: screen;
    }
    figcaption {
      font: italic 13px var(--font-serif);
      color: var(--muted-foreground);
      margin-top: 13px;
    }
    figcaption a:hover {
      color: var(--accent);
    }
    .meta {
      border-bottom: 1px solid var(--border);
      padding: 15px 6%;
      color: var(--muted-foreground);
    }
    .meta span {
      margin-left: 16px;
      color: var(--foreground);
    }
    @media (max-width: 1100px) {
      .paper {
        padding: 32px 5%;
      }
    }
    @media (max-width: 570px) {
      .paper {
        display: block;
        padding: 27px 7%;
      }
      .rubric {
        font-size: 10px;
      }
      figure {
        max-width: 160px;
        margin: 24px auto 0;
      }
    }
  `,
})
export class DemoPaper {
  readonly label = input.required<Sample['label']>();
}
