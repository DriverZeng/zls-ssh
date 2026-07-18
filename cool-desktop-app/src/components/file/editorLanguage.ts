import type { Extension } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { markdown } from '@codemirror/lang-markdown';

// Map file extension -> CodeMirror language extension factory.
const LANGUAGES: Record<string, () => Extension> = {
  js: () => javascript(),
  jsx: () => javascript({ jsx: true }),
  ts: () => javascript({ typescript: true }),
  tsx: () => javascript({ typescript: true, jsx: true }),
  mjs: () => javascript(),
  cjs: () => javascript(),
  json: () => json(),
  py: () => python(),
  css: () => css(),
  scss: () => css(),
  html: () => html(),
  htm: () => html(),
  md: () => markdown(),
  markdown: () => markdown(),
};

export function languageExtension(fileName: string): Extension[] {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const factory = LANGUAGES[ext];
  return factory ? [factory()] : [];
}
