export interface QalmaContentLimits {
  maxHtmlLength: number;
  maxMarkdownLength: number;
  /** Document nodes (including the root) plus marks on those nodes. */
  maxJsonNodes: number;
  /** Node depth, starting at one for the document root. */
  maxJsonDepth: number;
  /** Aggregate length of text nodes in UTF-16 code units. */
  maxJsonTextLength: number;
}

export const QALMA_DEFAULT_CONTENT_LIMITS: Readonly<QalmaContentLimits> =
  Object.freeze({
    maxHtmlLength: 1_000_000,
    maxMarkdownLength: 1_000_000,
    maxJsonNodes: 50_000,
    maxJsonDepth: 100,
    maxJsonTextLength: 1_000_000,
  });

export function resolveContentLimits(
  limits: Partial<QalmaContentLimits> | undefined,
): Readonly<QalmaContentLimits> {
  const resolved = Object.freeze({
    ...QALMA_DEFAULT_CONTENT_LIMITS,
    ...limits,
  });

  for (const [name, value] of Object.entries(resolved)) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new RangeError(
        `QALMA content limit ${name} must be a positive safe integer.`,
      );
    }
  }

  return resolved;
}

export function assertStringWithinLimit(
  value: unknown,
  maxLength: number,
  label: string,
): asserts value is string {
  if (typeof value !== 'string') {
    throw new TypeError(`QALMA ${label} must be a string.`);
  }

  if (value.length > maxLength) {
    throw new RangeError(
      `QALMA ${label} exceeds the configured limit of ${maxLength} characters.`,
    );
  }
}
