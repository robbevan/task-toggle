"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TaskTogglePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var TASKPAPER_EXTENSIONS = ["taskpaper"];
var TASK_LINE_REGEX = /^\s*-\s/;
var DONE_TAG_REGEX = /@done\(\d{4}-\d{2}-\d{2}\)/;
var DONE_TAG_STRIP_REGEX = /\s*@done\(\d{4}-\d{2}-\d{2}\)/;
var TaskTogglePlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.styleTimeout = null;
  }
  async onload() {
    this.registerDomEvent(document, "click", (evt) => {
      this.handleClick(evt);
    });
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.scheduleStyleUpdate();
      })
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (this.isTaskPaperFile(file)) {
          this.scheduleStyleUpdate();
        }
      })
    );
  }
  onunload() {
    document.querySelectorAll(".taskpaper-done").forEach((el) => {
      el.classList.remove("taskpaper-done");
    });
  }
  isTaskPaperFile(file) {
    if (!file)
      return false;
    return TASKPAPER_EXTENSIONS.includes(file.extension);
  }
  /**
   * Get the 1-based line number of a Monaco .view-line element
   * by matching its `top` position with the line number gutter.
   */
  getLineNumber(viewLine) {
    const top = viewLine.style.top;
    if (!top)
      return null;
    const editor = viewLine.closest(".monaco-editor");
    if (!editor)
      return null;
    const gutterEntries = editor.querySelectorAll(".margin-view-overlays > div");
    for (const entry of gutterEntries) {
      const el = entry;
      if (el.style.top === top) {
        const num = parseInt(el.textContent || "", 10);
        if (!isNaN(num))
          return num;
      }
    }
    return null;
  }
  /**
   * Find the .view-line element at a given Y coordinate by checking
   * bounding rects, since Monaco's line elements don't span full width.
   */
  findLineAtY(container, clientY) {
    const viewLines = container.querySelectorAll(".view-line");
    for (const vl of viewLines) {
      const rect = vl.getBoundingClientRect();
      if (clientY >= rect.top && clientY < rect.bottom) {
        return vl;
      }
    }
    return null;
  }
  /**
   * Check if the click landed on the dash character of a task line.
   */
  isDashClick(evt) {
    const range = document.caretRangeFromPoint(evt.clientX, evt.clientY);
    if (!range || !range.startContainer.textContent)
      return false;
    const text = range.startContainer.textContent;
    const offset = range.startOffset;
    return text[offset] === "-" || text[offset - 1] === "-";
  }
  async handleClick(evt) {
    const target = evt.target;
    const file = this.app.workspace.getActiveFile();
    if (!this.isTaskPaperFile(file))
      return;
    let lineEl = target.closest(".view-line");
    if (!lineEl) {
      const container = target.closest(".view-lines");
      if (container) {
        lineEl = this.findLineAtY(container, evt.clientY);
      }
    }
    if (!lineEl)
      return;
    if (!this.isDashClick(evt))
      return;
    const lineNumber = this.getLineNumber(lineEl);
    if (lineNumber === null)
      return;
    const content = await this.app.vault.read(file);
    const lines = content.split("\n");
    const lineIndex = lineNumber - 1;
    if (lineIndex < 0 || lineIndex >= lines.length)
      return;
    const lineText = lines[lineIndex];
    if (!TASK_LINE_REGEX.test(lineText))
      return;
    evt.preventDefault();
    evt.stopPropagation();
    lines[lineIndex] = this.toggleDoneTag(lineText);
    await this.app.vault.modify(file, lines.join("\n"));
  }
  scheduleStyleUpdate() {
    if (this.styleTimeout !== null) {
      window.clearTimeout(this.styleTimeout);
    }
    this.styleTimeout = window.setTimeout(() => {
      this.styleVisibleLines();
      this.styleTimeout = null;
    }, 100);
  }
  styleVisibleLines() {
    const file = this.app.workspace.getActiveFile();
    if (!this.isTaskPaperFile(file))
      return;
    const lines = document.querySelectorAll(".view-line");
    lines.forEach((line) => {
      const text = line.textContent || "";
      const isTask = TASK_LINE_REGEX.test(text);
      line.classList.toggle("taskpaper-task", isTask);
      line.classList.toggle("taskpaper-done", isTask && DONE_TAG_REGEX.test(text));
    });
  }
  toggleDoneTag(line) {
    if (DONE_TAG_REGEX.test(line)) {
      return line.replace(DONE_TAG_STRIP_REGEX, "");
    }
    const today = /* @__PURE__ */ new Date();
    const dateStr = today.toISOString().split("T")[0];
    return `${line} @done(${dateStr})`;
  }
};
