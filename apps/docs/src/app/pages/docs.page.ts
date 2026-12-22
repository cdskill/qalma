import { ChangeDetectionStrategy, Component } from '@angular/core';
import type { RouteMeta } from '@analogjs/router';
import { RouterOutlet } from '@angular/router';

import { DocsShell } from '../docs/docs-shell';
import { DOCS_NAV } from '../docs/docs-nav';

// Supplied by Vite from the same frontmatter as the Markdown exports.
declare const QALMA_GUIDE_DESCRIPTIONS: Record<string, string>;

export const routeMeta: RouteMeta = {
  data: { guideDescriptions: QALMA_GUIDE_DESCRIPTIONS },
};

/** Layout for every `/docs/*` route: the editor documentation section. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-docs-layout',
  imports: [DocsShell, RouterOutlet],
  template: `
    <app-docs-shell [groups]="nav" section="docs">
      <router-outlet />
    </app-docs-shell>
  `,
})
export default class DocsLayout {
  protected readonly nav = DOCS_NAV;
}
