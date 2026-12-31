export interface DocsNavItem {
  readonly title: string;
  readonly href: string;
}

export interface DocsNavGroup {
  readonly title: string;
  readonly items: readonly DocsNavItem[];
}

/** Top-level documentation section, used by the sidebar section switcher. */
export interface DocsSection {
  readonly id: 'docs' | 'kit';
  readonly label: string;
  /** Landing route the switcher links to. */
  readonly href: string;
}

/**
 * The two peer documentation sections. `docs` covers the headless
 * `@qalma/editor`; `kit` covers the optional `@qalma/kit` component layer.
 * Each renders its own scoped sidebar tree ({@link DOCS_NAV} / `KIT_NAV`).
 */
export const DOCS_SECTIONS: readonly DocsSection[] = [
  { id: 'docs', label: 'Docs', href: '/docs/introduction' },
  { id: 'kit', label: 'UI Kit', href: '/kit' },
];

/**
 * Left-nav structure for the docs site. Each item with an `/docs/...` href
 * is backed by a markdown file at `src/content/docs/<slug>.md` (see
 * `pages/docs/[slug].page.ts`); pages without a file yet fall back to a
 * "coming soon" placeholder rendered from the item's title.
 */
export const DOCS_NAV: readonly DocsNavGroup[] = [
  {
    title: 'Getting Started',
    items: [
      { title: 'Introduction', href: '/docs/introduction' },
      { title: 'Installation', href: '/docs/installation' },
      { title: 'Agent Skills', href: '/docs/agent-skills' },
      { title: 'Quick Start', href: '/docs/quick-start' },
    ],
  },
  {
    title: 'Core Concepts',
    items: [
      { title: 'Architecture', href: '/docs/architecture' },
      { title: 'Editor & Controller', href: '/docs/editor-controller' },
      { title: 'Plugins', href: '/docs/plugins' },
      { title: 'Commands', href: '/docs/commands' },
      { title: 'Targeted edits', href: '/docs/targeted-edits' },
      { title: 'Agent suggestions', href: '/docs/ai' },
      { title: 'AG-UI tool calls', href: '/docs/ag-ui' },
      { title: 'Selection', href: '/docs/selection' },
      { title: 'Content & Serialization', href: '/docs/content' },
      { title: 'Toolbar', href: '/docs/toolbar' },
    ],
  },
  {
    title: 'Formatting',
    items: [
      { title: 'Text Formatting', href: '/docs/text-formatting' },
      { title: 'Inline Code', href: '/docs/inline-code' },
      { title: 'Monospace', href: '/docs/monospace' },
      { title: 'Color & Highlight', href: '/docs/color-highlight' },
      { title: 'Subscript & Superscript', href: '/docs/subscript-superscript' },
      { title: 'Clear Formatting', href: '/docs/clear-formatting' },
    ],
  },
  {
    title: 'Document Structure',
    items: [
      { title: 'Headings', href: '/docs/headings' },
      { title: 'Lists', href: '/docs/lists' },
      { title: 'Task List', href: '/docs/task-list' },
      { title: 'Blockquote', href: '/docs/blockquote' },
      { title: 'Table', href: '/docs/table' },
      { title: 'Horizontal Rule', href: '/docs/horizontal-rule' },
      { title: 'Hard Break & Trailing Paragraph', href: '/docs/hard-break' },
    ],
  },
  {
    title: 'Media & Links',
    items: [
      { title: 'Image', href: '/docs/image' },
      { title: 'Link', href: '/docs/link' },
    ],
  },
  {
    title: 'Productivity',
    items: [
      { title: 'Slash Commands', href: '/docs/slash-command' },
      { title: 'Mention', href: '/docs/mention' },
      { title: 'Drag Handle', href: '/docs/drag-handle' },
      { title: 'History (Undo/Redo)', href: '/docs/history' },
      { title: 'Paste Rules', href: '/docs/paste-rules' },
      { title: 'Placeholder', href: '/docs/placeholder' },
      { title: 'Code Block', href: '/docs/code-block' },
      { title: 'Character Count', href: '/docs/character-count' },
      { title: 'File Handler', href: '/docs/file-handler' },
      { title: 'Find & Replace', href: '/docs/find-replace' },
      { title: 'Unique IDs', href: '/docs/unique-id' },
    ],
  },
  {
    title: 'Layout',
    items: [{ title: 'Text Align', href: '/docs/text-align' }],
  },
  {
    title: 'Guides',
    items: [
      { title: 'Angular Blocks', href: '/docs/angular-blocks' },
      { title: 'Building a Custom Plugin', href: '/docs/custom-plugin' },
      { title: 'Building a Custom Toolbar', href: '/docs/custom-toolbar' },
      { title: 'Forms Integration', href: '/docs/forms-integration' },
      { title: 'Theming & Styling', href: '/docs/theming' },
      { title: 'Accessibility', href: '/docs/accessibility' },
      { title: 'SSR & Zoneless', href: '/docs/ssr' },
      { title: 'Security', href: '/docs/security' },
    ],
  },
  {
    title: 'Examples',
    items: [
      { title: 'Live Playground', href: '/#playground' },
      { title: 'Recipes', href: '/docs/recipes' },
    ],
  },
  {
    title: 'Resources',
    items: [
      { title: 'Bundle Size', href: '/docs/bundle-size' },
      { title: 'Comparison', href: '/docs/comparison' },
      { title: 'Changelog', href: '/docs/changelog' },
      { title: 'Roadmap', href: '/docs/roadmap' },
      { title: 'Testing Strategy', href: '/docs/testing-strategy' },
      { title: 'Contributing', href: '/docs/contributing' },
    ],
  },
];

/** Looks up a nav item by its `/docs/<slug>` route slug. */
export function findDocsNavItem(slug: string): DocsNavItem | undefined {
  const href = `/docs/${slug}`;

  for (const group of DOCS_NAV) {
    const item = group.items.find((entry) => entry.href === href);

    if (item) {
      return item;
    }
  }

  return undefined;
}
