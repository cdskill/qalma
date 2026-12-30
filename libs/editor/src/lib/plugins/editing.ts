import { DOMParser } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';

import {
  assertStringWithinLimit,
  QALMA_DEFAULT_CONTENT_LIMITS,
} from '../editor/content-limits';
import { isTextRange } from '../editor/edit-target';
import { createQalmaPlugin, QalmaCommandHandler } from './qalma-plugin';

function editableSelection(state: EditorState) {
  return (
    state.selection instanceof TextSelection &&
    isTextRange(state.doc, state.selection)
  );
}

function textCommand(
  mode: 'insert' | 'replace',
  limit: number,
): QalmaCommandHandler<string> {
  return (state, dispatch, _view, value) => {
    if (
      typeof value !== 'string' ||
      !value ||
      (mode === 'insert' ? !state.selection.empty : state.selection.empty) ||
      !editableSelection(state)
    )
      return false;
    assertStringWithinLimit(value, limit, 'text');
    const { from } = state.selection;
    const tr = state.tr.insertText(value);
    if (!tr.docChanged) return false;
    // Leave the replacement selected so subsequent marks apply to the new text.
    if (mode === 'replace')
      tr.setSelection(TextSelection.create(tr.doc, from, from + value.length));
    dispatch?.(tr);
    return true;
  };
}

const deleteSelection: QalmaCommandHandler<never> = (state, dispatch) => {
  if (state.selection.empty || !editableSelection(state)) return false;
  dispatch?.(state.tr.deleteSelection());
  return true;
};

export const EditingPlugin = /* @__PURE__ */ createQalmaPlugin({
  key: 'editing',
  commands: (schema, limits = QALMA_DEFAULT_CONTENT_LIMITS) => {
    const insertContent: QalmaCommandHandler<string> = (
      state,
      dispatch,
      _view,
      html,
    ) => {
      if (typeof html !== 'string' || !editableSelection(state)) return false;
      assertStringWithinLimit(html, limits.maxHtmlLength, 'HTML content');
      const template = document.createElement('template');
      template.innerHTML = html;
      const slice = DOMParser.fromSchema(schema).parseSlice(template.content);
      if (!slice.size) return false;
      const tr = state.tr.replaceSelection(slice);
      if (!tr.docChanged) return false;
      dispatch?.(tr);
      return true;
    };
    return {
      insertText: textCommand('insert', limits.maxJsonTextLength),
      replaceSelection: textCommand('replace', limits.maxJsonTextLength),
      deleteSelection,
      insertContent,
    };
  },
});
