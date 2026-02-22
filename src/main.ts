import { Plugin, TFile } from 'obsidian';

const TASKPAPER_EXTENSIONS = ['taskpaper'];
const TASK_LINE_REGEX = /^\s*-\s/;
const DONE_TAG_REGEX = /@done\(\d{4}-\d{2}-\d{2}\)/;
const DONE_TAG_STRIP_REGEX = /\s*@done\(\d{4}-\d{2}-\d{2}\)/;

export default class TaskTogglePlugin extends Plugin {
  private styleTimeout: number | null = null;

  async onload() {
    this.registerDomEvent(document, 'click', (evt: MouseEvent) => {
      this.handleClick(evt);
    });

    this.registerEvent(
      this.app.workspace.on('active-leaf-change', () => {
        this.scheduleStyleUpdate();
      })
    );

    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (this.isTaskPaperFile(file)) {
          this.scheduleStyleUpdate();
        }
      })
    );
  }

  onunload() {
    document.querySelectorAll('.taskpaper-done').forEach(el => {
      el.classList.remove('taskpaper-done');
    });
  }

  private isTaskPaperFile(file: TFile | null): boolean {
    if (!file) return false;
    return TASKPAPER_EXTENSIONS.includes(file.extension);
  }

  /**
   * Get the 1-based line number of a Monaco .view-line element
   * by matching its `top` position with the line number gutter.
   */
  private getLineNumber(viewLine: HTMLElement): number | null {
    const top = viewLine.style.top;
    if (!top) return null;

    const editor = viewLine.closest('.monaco-editor');
    if (!editor) return null;

    // Match against line number gutter entries which share the same `top` value
    const gutterEntries = editor.querySelectorAll('.margin-view-overlays > div');
    for (const entry of gutterEntries) {
      const el = entry as HTMLElement;
      if (el.style.top === top) {
        const num = parseInt(el.textContent || '', 10);
        if (!isNaN(num)) return num;
      }
    }

    return null;
  }

  /**
   * Find the .view-line element at a given Y coordinate by checking
   * bounding rects, since Monaco's line elements don't span full width.
   */
  private findLineAtY(container: HTMLElement, clientY: number): HTMLElement | null {
    const viewLines = container.querySelectorAll('.view-line');
    for (const vl of viewLines) {
      const rect = (vl as HTMLElement).getBoundingClientRect();
      if (clientY >= rect.top && clientY < rect.bottom) {
        return vl as HTMLElement;
      }
    }
    return null;
  }

  /**
   * Check if the click landed on the dash character of a task line.
   */
  private isDashClick(evt: MouseEvent): boolean {
    const range = document.caretRangeFromPoint(evt.clientX, evt.clientY);
    if (!range || !range.startContainer.textContent) return false;

    const text = range.startContainer.textContent;
    const offset = range.startOffset;

    // Check the character at or immediately before the caret position
    return text[offset] === '-' || text[offset - 1] === '-';
  }

  private async handleClick(evt: MouseEvent) {
    const target = evt.target as HTMLElement;
    const file = this.app.workspace.getActiveFile();
    if (!this.isTaskPaperFile(file)) return;

    // Find the clicked line — either directly or by Y coordinate
    let lineEl: HTMLElement | null = target.closest('.view-line');
    if (!lineEl) {
      const container = target.closest('.view-lines') as HTMLElement | null;
      if (container) {
        lineEl = this.findLineAtY(container, evt.clientY);
      }
    }
    if (!lineEl) return;

    // Only toggle when clicking the dash, let other clicks through for editing
    if (!this.isDashClick(evt)) return;

    const lineNumber = this.getLineNumber(lineEl as HTMLElement);
    if (lineNumber === null) return;

    const content = await this.app.vault.read(file!);
    const lines = content.split('\n');
    const lineIndex = lineNumber - 1;

    if (lineIndex < 0 || lineIndex >= lines.length) return;

    const lineText = lines[lineIndex];
    if (!TASK_LINE_REGEX.test(lineText)) return;

    evt.preventDefault();
    evt.stopPropagation();

    lines[lineIndex] = this.toggleDoneTag(lineText);
    await this.app.vault.modify(file!, lines.join('\n'));
  }

  private scheduleStyleUpdate() {
    if (this.styleTimeout !== null) {
      window.clearTimeout(this.styleTimeout);
    }
    this.styleTimeout = window.setTimeout(() => {
      this.styleVisibleLines();
      this.styleTimeout = null;
    }, 100);
  }

  private styleVisibleLines() {
    const file = this.app.workspace.getActiveFile();
    if (!this.isTaskPaperFile(file)) return;

    const lines = document.querySelectorAll('.view-line');
    lines.forEach(line => {
      const text = line.textContent || '';
      const isTask = TASK_LINE_REGEX.test(text);

      line.classList.toggle('taskpaper-task', isTask);
      line.classList.toggle('taskpaper-done', isTask && DONE_TAG_REGEX.test(text));
    });
  }

  private toggleDoneTag(line: string): string {
    if (DONE_TAG_REGEX.test(line)) {
      return line.replace(DONE_TAG_STRIP_REGEX, '');
    }
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    return `${line} @done(${dateStr})`;
  }
}
