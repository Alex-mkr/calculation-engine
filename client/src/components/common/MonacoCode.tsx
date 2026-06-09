"use client";

// MonacoCode — read-only Monaco editor used to render code samples in the
// Integration API docs modal. Syntax-highlights JSON / shell / JavaScript and
// auto-sizes its height to the content (capped, with internal scroll past it).
//
// Monaco loads its assets from jsdelivr at runtime via @monaco-editor/react's
// default Loader, so the bundle stays small. The wrapper is purely client-side
// — never imported into a server-rendered path.

import Editor, { loader, type OnMount } from "@monaco-editor/react";
import { useMemo, useRef } from "react";
import type { editor as MonacoEditor } from "monaco-editor";

// Pin a known-good Monaco version. This is the version `monaco-editor` resolves
// to in package.json so the CDN copy stays in lockstep with the local types.
loader.config({
  paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs" },
});

export type MonacoLanguage = "json" | "shell" | "javascript" | "plaintext";

export interface MonacoCodeProps {
  value: string;
  language: MonacoLanguage;
  /** Lines of code shown before the editor adds an internal scroll. */
  maxLines?: number;
  testId?: string;
}

const LINE_HEIGHT = 19; // monaco default lineHeight at fontSize 13
const PAD = 12;

export function MonacoCode({
  value,
  language,
  maxLines = 14,
  testId,
}: MonacoCodeProps) {
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);

  const lineCount = useMemo(() => value.split("\n").length, [value]);
  const height = Math.min(lineCount, maxLines) * LINE_HEIGHT + PAD * 2;

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    // Read-only flat look — no breadcrumbs, no glyph margin, no minimap.
    editor.updateOptions({
      readOnly: true,
      domReadOnly: true,
      minimap: { enabled: false },
      lineNumbers: "off",
      glyphMargin: false,
      folding: false,
      lineDecorationsWidth: 0,
      lineNumbersMinChars: 0,
      renderLineHighlight: "none",
      scrollBeyondLastLine: false,
      scrollbar: {
        vertical: "auto",
        horizontal: "auto",
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
      },
      contextmenu: false,
      fontFamily:
        "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace",
      fontSize: 13,
      padding: { top: PAD, bottom: PAD },
      wordWrap: "off",
      automaticLayout: true,
      tabSize: 2,
    });
    // Force-color the gutter / background to the Pixel surface so it blends in.
    monaco.editor.defineTheme("pixel-light", {
      base: "vs",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#f6f7f9",
        "editor.foreground": "#1f2329",
        "editorLineNumber.foreground": "#94a3b8",
        "editor.lineHighlightBackground": "#f6f7f9",
        "editorIndentGuide.background1": "#e2e8f0",
      },
    });
    monaco.editor.setTheme("pixel-light");
  };

  return (
    <div
      data-testid={testId}
      style={{
        borderRadius: "var(--pxl-radius-md)",
        borderStyle: "solid",
        borderWidth: 1,
        borderColor: "var(--pxl-border-subtle)",
        overflow: "hidden",
        background: "#f6f7f9",
      }}
    >
      <Editor
        height={height}
        language={language}
        value={value}
        onMount={handleMount}
        loading={
          <div
            style={{
              padding: 12,
              fontFamily:
                "ui-monospace, SFMono-Regular, monospace",
              fontSize: 12.5,
              color: "var(--pxl-text-placeholder)",
            }}
          >
            Loading editor…
          </div>
        }
        options={{
          readOnly: true,
          domReadOnly: true,
          minimap: { enabled: false },
          lineNumbers: "off",
          glyphMargin: false,
          folding: false,
          renderLineHighlight: "none",
          scrollBeyondLastLine: false,
        }}
      />
    </div>
  );
}
