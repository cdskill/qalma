import type { Injector, Signal } from '@angular/core';
import type { Transaction } from 'prosemirror-state';
import type { NodeViewConstructor } from 'prosemirror-view';

import type { QalmaPlugin } from '../plugins/qalma-plugin';

// Bind views per mount. Plugin definitions can be shared across applications.
export const blockView = Symbol('qalmaBlockView');

export interface BlockPlugin extends QalmaPlugin {
  [blockView]?: (
    injector: Injector,
    editable: Signal<boolean>,
    commit: (tr: Transaction) => boolean,
  ) => NodeViewConstructor;
}
