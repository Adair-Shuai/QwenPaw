import type { editor } from "monaco-editor";

// A small hand movement across a character boundary should place the caret,
// while an intentional drag (even one that returns to its start) stays intact.
export function guardMarkdownClick(instance: editor.IStandaloneCodeEditor) {
  let start: editor.IEditorMouseEvent | undefined;
  const moved = ({ event }: editor.IEditorMouseEvent) =>
    start &&
    Math.hypot(event.posx - start.event.posx, event.posy - start.event.posy) >
      3;

  instance.onMouseDown((mouse) => {
    start = undefined;
    const { event, target } = mouse;
    if (
      instance.getModel()?.getLanguageId() === "markdown" &&
      target.element?.closest(".view-lines") &&
      target.position &&
      event.leftButton &&
      event.detail === 1 &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      start = mouse;
    }
  });
  instance.onMouseMove((mouse) => {
    if (moved(mouse)) start = undefined;
  });
  instance.onMouseUp((mouse) => {
    const position = start?.target.position;
    const click = position && !moved(mouse);
    start = undefined;
    if (!click || !position || mouse.event.shiftKey) return;
    const selections = instance.getSelections();
    if (
      selections?.length === 1 &&
      !selections[0].isEmpty() &&
      selections[0].getSelectionStart().equals(position)
    ) {
      instance.setPosition(position);
    }
  });
}

const positions = new Map<
  string,
  { lineNumber: number; column: number; top: number }
>();

export function rememberPosition(editor: editor.IStandaloneCodeEditor) {
  function restore() {
    const model = editor.getModel();
    if (model?.getLanguageId() !== "markdown") return;
    const saved = positions.get(model.uri.toString());
    if (saved) {
      editor.setPosition(model.validatePosition(saved));
      editor.setScrollTop(saved.top);
    }
  }
  function capture() {
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!position || model?.getLanguageId() !== "markdown") return;
    const key = model.uri.toString();
    positions.delete(key);
    positions.set(key, { ...position, top: editor.getScrollTop() });
    if (positions.size > 80) positions.delete(positions.keys().next().value!);
  }
  restore();
  editor.onDidChangeModel(restore);
  editor.onDidChangeCursorPosition(capture);
  editor.onDidScrollChange(capture);
}
