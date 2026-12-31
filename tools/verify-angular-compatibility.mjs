#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const major = Number(process.argv[2]);

if (major !== 21 && major !== 22) {
  throw new Error('Usage: node tools/verify-angular-compatibility.mjs <21|22>');
}

const workspaceRoot = resolve(import.meta.dirname, '..');
const editorPackage = join(workspaceRoot, 'dist/libs/editor');
const kitPackage = join(workspaceRoot, 'dist/libs/ui-kit');

if (!existsSync(editorPackage) || !existsSync(kitPackage)) {
  throw new Error(
    'Build the editor and UI kit before running Angular compatibility verification.',
  );
}

const fixtureRoot = mkdtempSync(
  join(tmpdir(), `qalma-angular-${major}-compat-`),
);
const angularVersion = `^${major}.0.0`;
const iconsVersion = major === 21 ? '^33.2.3' : '^36.2.1';
const typescriptVersion = major === 21 ? '~5.9.2' : '~6.0.0';

try {
  const editorTarball = pack(editorPackage);
  const kitTarball = pack(kitPackage);

  writeFileSync(
    join(fixtureRoot, 'package.json'),
    JSON.stringify(
      {
        name: `qalma-angular-${major}-compatibility`,
        private: true,
        type: 'module',
        dependencies: {
          '@angular/common': angularVersion,
          '@angular/compiler': angularVersion,
          '@angular/compiler-cli': angularVersion,
          '@angular/core': angularVersion,
          '@angular/forms': angularVersion,
          '@angular/platform-browser': angularVersion,
          '@ng-icons/core': iconsVersion,
          '@ng-icons/lucide': iconsVersion,
          '@qalma/editor': `file:${editorTarball}`,
          '@qalma/kit': `file:${kitTarball}`,
          rxjs: '^7.8.2',
          tslib: '^2.9.1',
          typescript: typescriptVersion,
        },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(fixtureRoot, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ES2022',
          moduleResolution: 'bundler',
          experimentalDecorators: true,
          noUncheckedSideEffectImports: true,
          skipLibCheck: false,
          strict: true,
        },
        angularCompilerOptions: {
          strictTemplates: true,
        },
        files: ['fixture.ts'],
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(fixtureRoot, 'ticket.ts'),
    `import { Component, input, output } from '@angular/core';
import { createAngularBlock, QalmaBlock } from '@qalma/editor';

@Component({ standalone: true, template: '{{ block().attrs().id }}' })
class Ticket {
  readonly block = input.required<QalmaBlock<{ id: string }>>();
}

export const ticket = createAngularBlock({
  name: 'ticket',
  component: Ticket,
  attributes: { id: (v): v is string => v.length > 0 },
  text: ({ id }) => id,
});

@Component({ standalone: true, template: '{{ ticketId() }}' })
class ExistingCard {
  readonly ticketId = input.required<string>({ alias: 'itemId' });
  readonly quantity = input(0, {transform: (v: string) => Number(v)});
  readonly changed = output<string>({ alias: 'itemChanged' });
  readonly deleted = output<void>();
}
const base = {
  name: 'card' as const,
  component: ExistingCard,
  attributes: { id: (v: string): v is string => !!v },
  text: ({ id }: { id: string }) => id,
};
export const card = createAngularBlock({
  ...base,
  inputs: block => ({ ticketId: block.attrs().id, quantity: '2' }),
  outputs: block => ({
    changed: id => {
      // @ts-expect-error inferred output payload is a string
      id.toFixed();
      block.update({ id });
    },
    deleted: () => block.remove(),
  }),
});

// @ts-expect-error transformed input expects its write type
createAngularBlock({ ...base, inputs: () => ({ quantity: 2 }) });
// @ts-expect-error unknown input next to a valid input
createAngularBlock({ ...base, inputs: () => ({ticketId:'ok', missing:1}) });
// @ts-expect-error output bindings use the property name
createAngularBlock({ ...base, inputs: () => ({}), outputs: () => ({ deleted: () => {}, itemChanged: () => {} }) });
// @ts-expect-error handler cannot take a number
createAngularBlock({ ...base, inputs: () => ({}), outputs: () => ({ changed: (n: number) => {} }) });

`,
  );
  writeFileSync(
    join(fixtureRoot, 'fixture.ts'),
    `import { Component } from '@angular/core';
import { card, ticket } from './ticket';
import {
  EditingPlugin,
  QalmaContent,
  QalmaEditor,
  createQalmaEditor,
} from '@qalma/editor';
import { EssentialsKit } from '@qalma/editor/essentials';
import { connectQalmaAgent, rewriteTextTool, tableTool, toggleMarkTool } from '@qalma/editor/ai';
import { createAgUiSession } from '@qalma/editor/ag-ui';
import '@qalma/editor/forms';
import '@qalma/editor/markdown';
import { TablePlugin } from '@qalma/editor/table';
import { QalmaToolbarButton } from '@qalma/kit';
import '@qalma/kit/headless';

@Component({
  standalone: true,
  imports: [QalmaEditor, QalmaContent, QalmaToolbarButton],
  template: \`
    <qalma-editor [editor]="editor">
      <qalma-toolbar-button
        command="toggleBold"
        icon="lucideBold"
        label="Bold"
      />
      <button (click)="editor.execute('setLink', { href: '/docs' })">
        {{ editor.query('link')?.href }}
      </button>
      <button [disabled]="!editor.canExecute('insertTable', { rows: 2 })">
        {{ editor.query('isInTable') }}
      </button>
      <button (click)="editor.chain().focus().toggleBold().setLink('/docs').run()">Apply</button>
      <button (click)="editor.execute('insertTicket', { id: 'QA-1' })">Ticket</button>
      <button (click)="editor.chain().insertCard({ id: 'QA-2' }).run()">Card</button>
      <button (click)="editor.chain(editor.captureSelection()).replaceSelection('Hello').toggleBold().run()">Replace</button>
      <button (click)="assistant.propose('Rewrite')">{{ assistant.text() }}</button>
      <button (click)="assistant.accept()" [disabled]="assistant.status() !== 'ready'">Accept</button>
      <button (click)="chat.propose('Rewrite')">{{ chat.status() }}</button>
      <qalma-content />
    </qalma-editor>
  \`,
})
export class CompatibilityFixture {
  readonly editor = createQalmaEditor({ plugins: [card, ticket, EditingPlugin, ...EssentialsKit, TablePlugin.configure({ resizable: false })] });
  readonly assistant = connectQalmaAgent({
    editor: this.editor,
    tools: [rewriteTextTool(), tableTool(), toggleMarkTool('bold')],
    run: request => Promise.resolve(request.text),
  });
  readonly session = createAgUiSession(message => message.toolCallId);
  readonly chat = this.session.connect({
    editor: this.editor, tools: [rewriteTextTool()],
    run: request => [{type: 'TOOL_CALL_START', toolCallId: 'a', toolCallName: request.tools[0].name},
      { type: 'TOOL_CALL_ARGS', toolCallId: 'a', delta: JSON.stringify({text: 'Hello'}) },
      { type: 'TOOL_CALL_END', toolCallId: 'a' }],
  });
  readonly mail = createQalmaEditor({ plugins: [EditingPlugin] });
  // @ts-expect-error AG-UI must retain the installed plugin constraint.
  readonly invalidChat = this.session.connect({editor: this.mail, tools: [tableTool()], run: () => []});
  // @ts-expect-error A filled table requires the table schema as well as EditingPlugin.
  readonly invalid = connectQalmaAgent({editor: this.mail, tools: [tableTool()], run: () => 'ok'});
}
`,
  );

  run('npm', [
    'install',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--strict-peer-deps',
  ]);
  run(join(fixtureRoot, 'node_modules/.bin/ngc'), [
    '-p',
    join(fixtureRoot, 'tsconfig.json'),
  ]);

  // Compile the actual packed declarations with strictTemplates. A successful
  // compile here would mean invalid calls are slipping through the public API.
  writeFileSync(
    join(fixtureRoot, 'fixture.ts'),
    `import { Component } from '@angular/core';
import { card, ticket } from './ticket';
import { createQalmaEditor, EditingPlugin, LinkPlugin } from '@qalma/editor';
import { connectQalmaAgent, rewriteTextTool } from '@qalma/editor/ai';

@Component({ standalone: true, templateUrl: './invalid.html' })
export class InvalidInteractions {
  readonly editor = createQalmaEditor({ plugins: [card, ticket, EditingPlugin, LinkPlugin] });
  readonly assistant = connectQalmaAgent({editor: this.editor, tools: [rewriteTextTool()], run: () => 'ok'});
}
`,
  );
  writeFileSync(
    join(fixtureRoot, 'invalid.html'),
    `<button (click)="editor.execute('setLink', { href: 42 })"></button>
<button [disabled]="!editor.canExecute('insertTable')"></button>
{{ editor.query('link')?.missingProperty }}
<button (click)="editor.chain().setLink({ href: 42 }).run()"></button>
<button (click)="editor.chain().toggleBold().run()"></button>
<button (click)="editor.execute('insertTicket', { id: 42 })"></button>
<button (click)="editor.execute('insertCard', { id: false })"></button>
<button (click)="editor.chain(editor.captureSelection()).replaceSelection(42).run()"></button>
<button (click)="editor.chain(editor.captureRange({ from: 1, to: 2 })).toggleItalic().run()"></button>
<button (click)="assistant.propose(42)"></button>`,
  );
  const invalid = spawnSync(
    join(fixtureRoot, 'node_modules/.bin/ngc'),
    ['-p', 'tsconfig.json'],
    {
      cwd: fixtureRoot,
      encoding: 'utf8',
    },
  );
  const diagnostics = stripVTControlCharacters(invalid.stdout + invalid.stderr);
  for (const [line, code] of [
    [1, 2769],
    [2, 2769],
    [3, 2339],
    [4, 2322],
    [5, 2339],
    [6, 2769],
    [7, 2769],
    [8, 2345],
    [9, 2339],
    [10, 2345],
  ]) {
    if (
      invalid.status !== 1 ||
      !new RegExp(`invalid[.]html:${line}:.*TS${code}`).test(diagnostics)
    ) {
      throw new Error(
        `Expected TS${code} on template line ${line}.\n${diagnostics}`,
      );
    }
  }

  console.log(`Angular ${major} compatibility fixture compiled successfully.`);
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: fixtureRoot,
    encoding: 'utf8',
    stdio: 'inherit',
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} exited with status ${String(result.status)}.`,
    );
  }
}

function pack(packageRoot) {
  const result = spawnSync(
    'npm',
    ['pack', packageRoot, '--pack-destination', fixtureRoot],
    {
      cwd: fixtureRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`npm pack ${packageRoot} failed.`);
  }

  const filename = result.stdout.trim().split('\n').at(-1);

  if (!filename) {
    throw new Error(`npm pack ${packageRoot} did not return a tarball name.`);
  }

  return join(fixtureRoot, filename);
}
