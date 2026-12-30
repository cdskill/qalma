import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouteMeta } from '@analogjs/router';

import { UI_KIT_BEHAVIOR_PRIMITIVES } from '../../kit/ui-kit-docs-data';

export const routeMeta: RouteMeta = {
  title: 'UI Kit Primitives',
  meta: [
    {
      name: 'description',
      content:
        'Behavior primitives exported by @qalma/kit for custom Qalma editor UI.',
    },
  ],
};

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-ui-kit-primitives-docs',
  template: `
    <article class="space-y-10">
      <header class="space-y-4">
        <p
          class="text-xs font-semibold uppercase tracking-[0.12em] text-accent"
        >
          UI Kit
        </p>
        <h1
          class="font-serif text-4xl font-medium leading-[1.1] tracking-tight"
        >
          Behavior primitives
        </h1>
        <p class="text-base leading-7 text-muted-foreground">
          These exports are not visible components, but they are public because
          consumers often need the same placement, dismissal, and keyboard
          behavior for custom surfaces.
        </p>
      </header>

      <section class="space-y-4">
        <h2 id="exports">Exports</h2>
        <div class="site-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Export</th>
                <th>Purpose</th>
              </tr>
            </thead>
            <tbody>
              @for (primitive of primitives; track primitive.name) {
                <tr>
                  <td class="font-mono text-xs">
                    {{ primitive.name }}
                  </td>
                  <td>
                    {{ primitive.description }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="space-y-4">
        <h2 id="guidance">Guidance</h2>
        <p class="leading-7 text-muted-foreground">
          Prefer the ready-made kit components when their UI fits. Reach for
          primitives when your product owns the visual shell but still needs
          reliable caret placement, outside dismissal, or list navigation.
        </p>
      </section>
    </article>
  `,
})
export default class UiKitPrimitivesDocsPage {
  protected readonly primitives = UI_KIT_BEHAVIOR_PRIMITIVES;
}
