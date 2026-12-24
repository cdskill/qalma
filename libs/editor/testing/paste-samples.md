# Structured clipboard samples

The cases in [paste-rules.spec.ts](../src/lib/plugins/paste-rules.spec.ts) model
small parts of public clipboard fixtures. The tests use newly written HTML with
anonymous cell labels. They retain the following structural cues.

| Source fixture                                                                                                                                                              | Structure exercised                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| [Word](https://github.com/ckeditor/ckeditor5/blob/af6bc576ebc9b912dfa5a442aaf8b61d71d5ccc4/packages/ckeditor5-paste-from-office/tests/_data/bookmark/table/input.word.html) | Office paragraphs and namespace tags inside cells       |
| [Google Docs](https://github.com/Soesah/JigsawXML/blob/c69220e0d8b007e191b33135ec2ffa777e20a1ff/src/jigsaw/document/fixtures/clipboard/google-docs.html)                    | Outer bold wrapper, column group and nested paragraphs  |
| [Excel](https://github.com/bastienR17/DSFR-VScode/blob/47988492073f4460471bd4392e3658fc50269ff8/test/fixtures/excel.html)                                                   | Fragment markers, column widths and spreadsheet classes |

## Browser clipboard check

In Excel for the web, copy A1:B13 from the [Plotly sample workbook](https://github.com/plotly/datasets/blob/master/data-matlab-excel-example.xlsx).
Select the sandbox content and paste with the keyboard. Check that the editor
shows one table with 13 rows and two columns. Undo and redo, edit the first
cell, then paste the same range into that cell. Undo should restore the edit
and redo should restore the range without nesting a second table.

On macOS with Chromium 161.0.8219.4, both pastes preserved all 26 displayed
values. Excel supplied HTML and plain text. The editor reported no table or
image replacements. Both undo and redo checks passed.

## Additional checks

For a native clipboard check with merged cells,
copy a two-by-two grid with a header and a merged cell from each application
into the sandbox. Repeat in an existing table, undo, redo, and inspect the
serialized output. Record the source version, OS, browser and results. Use
only test data and remove identifiers, file paths and external resource URLs
before adding a new fixture.
