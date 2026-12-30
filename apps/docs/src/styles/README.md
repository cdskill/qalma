# Qalma website design system

Keep this theme in `apps/docs`. The library and its consumers have independent
styles. Avoid imports from this directory in packages, example recipes or the
sandbox.

- Change light and dark colors, type scales, spacing and radii in
  [tokens.css](tokens.css). It also maps semantic colors to Tailwind. Use
  `bg-card`, `border-border`, `text-muted-foreground` or the matching CSS
  variables. The three font families are served from `public/fonts`.
- Use [site-surfaces.css](site-surfaces.css) for patterns shared by static
  output and interactive components. Apply `site-document` to a long-form
  content surface or preview. Keep controls outside it. Comments, reviews and
  short form fields use the compact UI scale.
- Tables in documents, Markdown guides and editors share one treatment.
  Wrap standalone reference tables in `site-table-scroll`. Only live editors
  need resize handles and cell selection. Keep the rounded outer border
  separate from the cells.
- Keep layout and illustration details local to components. Test the home
  samples, agent preview, playground, examples, guide and kit pages in both
  themes. Check narrow widths, keyboard navigation and column resizing.
