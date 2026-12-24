import { TablePlugin } from '@qalma/editor/table';
import {
  BoldPlugin,
  ImagePlugin,
  HistoryPlugin,
  ColorPlugin,
  LINK_PLUGIN_DEFAULT_OPTIONS,
  LinkPlugin,
  PASTE_RULES_PLUGIN_DEFAULT_OPTIONS,
  PasteRulesPlugin,
} from '../../index';
import {
  mountEditor,
  pasteClipboard,
  selectEditorRange,
} from '../../../testing/editor-test-utils';

describe('PasteRulesPlugin', () => {
  it('autolinks plain text URLs when the link mark is available', () => {
    const mounted = mountEditor({
      content: '<p></p>',
      plugins: [LinkPlugin, PasteRulesPlugin],
    });

    try {
      const event = pasteClipboard(mounted.editor, {
        text: 'Read https://angular.dev/docs.',
      });

      expect(PasteRulesPlugin.key).toBe('pasteRules');
      expect(event.defaultPrevented).toBe(true);
      expect(mounted.editor.html()).toBe(
        '<p>Read <a href="https://angular.dev/docs" target="_blank" rel="noopener noreferrer">https://angular.dev/docs</a>.</p>',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('cleans pasted HTML links and drops unsupported markup', () => {
    const mounted = mountEditor({
      content: '<p></p>',
      plugins: [LinkPlugin, ColorPlugin, PasteRulesPlugin],
    });

    try {
      const event = pasteClipboard(mounted.editor, {
        html: '<a href="/docs" class="text-red-500" style="color: red;"><span style="color: red;">Docs</span><script>alert(1)</script></a>',
        text: 'Docs',
      });

      expect(event.defaultPrevented).toBe(true);
      expect(mounted.editor.html()).toBe(
        '<p><a href="/docs" target="_blank" rel="noopener noreferrer">Docs</a></p>',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('uses clipboard URL metadata when pasted HTML omits the anchor', () => {
    const mounted = mountEditor({
      content: '<p></p>',
      plugins: [LinkPlugin, ColorPlugin, PasteRulesPlugin],
    });

    try {
      pasteClipboard(mounted.editor, {
        html: '<span style="color: red;">Server-Side Rendering</span>',
        text: 'Server-Side Rendering',
        uriList: 'https://analogjs.org/docs/features/server-side-rendering',
      });

      expect(mounted.editor.html()).toBe(
        '<p><a href="https://analogjs.org/docs/features/server-side-rendering" target="_blank" rel="noopener noreferrer">Server-Side Rendering</a></p>',
      );
    } finally {
      mounted.unmount();
    }
  });

  it('leaves plain text unlinked when autolink is disabled', () => {
    const textMounted = mountEditor({
      content: '<p></p>',
      plugins: [
        LinkPlugin,
        PasteRulesPlugin.configure({
          autolink: false,
        }),
      ],
    });

    try {
      pasteClipboard(textMounted.editor, {
        text: 'https://angular.dev',
      });

      expect(textMounted.editor.html()).toBe('<p>https://angular.dev</p>');
    } finally {
      textMounted.unmount();
    }
  });

  // Reduced and anonymized clipboard structures. See testing/paste-samples.md.
  it.each([
    [
      'Word',
      '<table class="MsoTableGrid"><tr><td><p class="MsoNormal">A<o:p></o:p></p></td><td><p class="MsoNormal">B</p></td></tr></table>',
    ],
    [
      'Google Docs',
      '<b id="docs-internal-guid-example" style="font-weight: normal"><div dir="ltr"><table><colgroup><col width="150"><col width="150"></colgroup><tbody><tr><td><p dir="ltr"><span>A</span></p></td><td><p dir="ltr"><span>B</span></p></td></tr></tbody></table></div></b>',
    ],
    [
      'Excel',
      '<html><head><style>.xl65{font-weight:700}</style></head><body><table border="0"><!--StartFragment--><col span="2"><tr height="20"><td class="xl65">A</td><td class="xl65">B</td></tr><!--EndFragment--></table></body></html>',
    ],
  ])('keeps the cells from %s without importing presentation', (_, html) => {
    const { editor, unmount } = mountEditor({
      plugins: [PasteRulesPlugin, TablePlugin, BoldPlugin],
    });
    try {
      pasteClipboard(editor, { text: 'A\tB', html });
      expect(editor.html()).toBe(
        '<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>',
      );
    } finally {
      unmount();
    }
  });

  it('keeps standalone clipboard rows when pasting into an existing cell', () => {
    const { editor, host, unmount } = mountEditor({
      plugins: [PasteRulesPlugin, TablePlugin],
      content: '<table><tr><td>Before</td><td>After</td></tr></table>',
    });
    try {
      selectEditorRange(editor, 4, 4);
      pasteClipboard(editor, {
        html: '<meta charset="utf-8"><tr><td>A</td><td>B</td></tr>',
        text: 'A\tB',
      });
      expect(host.querySelectorAll('table')).toHaveLength(1);
      expect(editor.html()).toBe(
        '<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>',
      );
    } finally {
      unmount();
    }
  });

  it('uses the schema for images and preserves safe merged header cells through history', () => {
    const { editor, host, unmount } = mountEditor({
      plugins: [
        TablePlugin,
        PasteRulesPlugin,
        ImagePlugin,
        LinkPlugin,
        HistoryPlugin,
      ],
    });
    try {
      const losses: unknown[] = [];
      host.addEventListener('qalma-paste-loss', (event) =>
        losses.push((event as CustomEvent).detail),
      );
      pasteClipboard(editor, {
        html: '<table onclick="bad()"><thead><tr><th colspan="2" style="color:red">AB</th></tr></thead><tbody><tr><td rowspan="-5" colspan="1e9"><a href="/page"><img src="/safe.png" alt="Photo" title="First" onerror="bad()" srcset="/other.png"></a></td><td>D</td></tr></tbody></table>',
        text: 'AB D',
        uriList: 'https://example.com',
      });
      const saved = editor.html();
      expect(saved).toContain('<th colspan="2"><p>AB</p></th>');
      expect(saved).toContain(
        '<img src="/safe.png" alt="Photo" title="First">',
      );
      expect(saved).not.toMatch(
        /onclick|onerror|srcset|bad|style|1e9|rowspan|example.com/,
      );
      expect(losses).toEqual([]);
      expect(editor.execute('undo')).toBe(true);
      expect(editor.html()).toBe('<p></p>');
      expect(editor.execute('redo')).toBe(true);
      expect(editor.html()).toBe(saved);
    } finally {
      unmount();
    }
  });

  it('keeps row and cell boundaries and alt text when schema plugins are missing', () => {
    const { editor, host, unmount } = mountEditor({
      plugins: [PasteRulesPlugin],
    });
    try {
      const losses: unknown[] = [];
      host.addEventListener('qalma-paste-loss', (event) =>
        losses.push((event as CustomEvent).detail),
      );
      pasteClipboard(editor, {
        html: '<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td><img src="/d.png" alt="D"></td></tr></table>',
        text: 'ABCD',
      });
      expect(editor.html()).toBe('<p>A | B</p><p>C | D</p>');
      expect(losses).toEqual([{ tables: 1, images: 1 }]);
    } finally {
      unmount();
    }
  });

  it('honors configured image policies and never replaces an active selection with an empty paste', () => {
    const { editor, host, unmount } = mountEditor({
      content: '<p>Keep</p>',
      plugins: [
        PasteRulesPlugin,
        ImagePlugin.configure({
          allowRelativeImages: false,
          allowedProtocols: ['https'],
        }),
      ],
    });
    try {
      const losses: unknown[] = [];
      host.addEventListener('qalma-paste-loss', (event) =>
        losses.push((event as CustomEvent).detail),
      );
      selectEditorRange(editor, 1, 5);
      pasteClipboard(editor, {
        text: '',
        html: '<img src="javascript:bad()"><img src="/bad"><img src="http://example.org/bad">',
      });
      expect(editor.html()).toBe('<p>Keep</p>');
      expect(losses).toEqual([{ tables: 0, images: 3 }]);
      pasteClipboard(editor, {
        text: '',
        html: '<img src="https://example.org/ok" alt="Good">',
      });
      expect(editor.html()).toBe(
        '<p><img src="https://example.org/ok" alt="Good"></p>',
      );
    } finally {
      unmount();
    }
  });

  it('exposes immutable defaults and validates configuration', () => {
    const configured = PasteRulesPlugin.configure({
      allowedProtocols: ['https'],
      allowRelativeLinks: false,
      defaultProtocol: 'https',
    });

    expect(Object.isFrozen(PASTE_RULES_PLUGIN_DEFAULT_OPTIONS)).toBe(true);
    expect(Object.isFrozen(PasteRulesPlugin.options)).toBe(true);
    expect(PASTE_RULES_PLUGIN_DEFAULT_OPTIONS).toEqual({
      autolink: true,
      allowedProtocols: LINK_PLUGIN_DEFAULT_OPTIONS.allowedProtocols,
      allowRelativeLinks: true,
      cleanHtml: true,
      defaultProtocol: 'https',
    });
    expect(PasteRulesPlugin.options).toEqual(
      PASTE_RULES_PLUGIN_DEFAULT_OPTIONS,
    );
    expect(configured.options).toEqual({
      autolink: true,
      allowedProtocols: ['https'],
      allowRelativeLinks: false,
      cleanHtml: true,
      defaultProtocol: 'https',
    });
    expect(() =>
      PasteRulesPlugin.configure({
        autolink: 'yes' as never,
      }),
    ).toThrowError('PasteRulesPlugin autolink must be a boolean.');
    expect(() =>
      PasteRulesPlugin.configure({
        allowedProtocols: [],
      }),
    ).toThrowError(
      'PasteRulesPlugin allowedProtocols must include at least one protocol.',
    );
    expect(() =>
      PasteRulesPlugin.configure({
        allowedProtocols: ['https:'],
      }),
    ).toThrowError(
      'PasteRulesPlugin allowedProtocols entries must be protocol names without colons.',
    );
    expect(() =>
      PasteRulesPlugin.configure({
        defaultProtocol: 'ftp' as never,
      }),
    ).toThrowError(
      'PasteRulesPlugin defaultProtocol must be "http" or "https".',
    );
    expect(() =>
      PasteRulesPlugin.configure({
        allowedProtocols: ['mailto'],
      }),
    ).toThrowError(
      'PasteRulesPlugin defaultProtocol must be included in allowedProtocols.',
    );
  });
});
