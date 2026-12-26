import { loader, Monaco } from '@monaco-editor/react';

export const MONACO_DARK_THEME = 'automation-dark';
export const MONACO_LIGHT_THEME = 'automation-light';

/**
 * Registers custom Monaco themes matching the Automation Studio
 * Obsidian Warm Amber (Dark) & Crisp Cream (Light) application styles.
 */
export const defineMonacoThemes = (monaco: Monaco): void => {
  if (!monaco || !monaco.editor) return;

  // 1. Dark Theme (Warm Charcoal #11100E with Primary Warm Orange #F26522)
  monaco.editor.defineTheme(MONACO_DARK_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'F5F3F0', background: '11100E' },
      { token: 'comment', foreground: '817B74', fontStyle: 'italic' },
      { token: 'comment.doc', foreground: '817B74', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'F26522', fontStyle: 'bold' },
      { token: 'keyword.control', foreground: 'F26522', fontStyle: 'bold' },
      { token: 'keyword.operator', foreground: 'C9C5C0' },
      { token: 'operator', foreground: 'C9C5C0' },
      { token: 'string', foreground: 'EAB308' },
      { token: 'string.escape', foreground: 'F87939' },
      { token: 'number', foreground: 'F87939' },
      { token: 'regexp', foreground: 'F87939' },
      { token: 'type', foreground: '3B82F6' },
      { token: 'type.identifier', foreground: '3B82F6' },
      { token: 'class', foreground: '3B82F6', fontStyle: 'bold' },
      { token: 'interface', foreground: '3B82F6' },
      { token: 'identifier', foreground: 'F5F3F0' },
      { token: 'variable', foreground: 'F5F3F0' },
      { token: 'variable.predefined', foreground: 'F26522' },
      { token: 'function', foreground: 'F87939' },
      { token: 'delimiter', foreground: 'C9C5C0' },
      { token: 'delimiter.bracket', foreground: 'C9C5C0' },
      { token: 'tag', foreground: 'F26522' },
      { token: 'attribute.name', foreground: '3B82F6' },
      { token: 'attribute.value', foreground: 'EAB308' },
      { token: 'meta', foreground: '817B74' },
    ],
    colors: {
      'editor.background': '#11100E',
      'editor.foreground': '#F5F3F0',
      'editorGutter.background': '#11100E',
      'editorLineNumber.foreground': '#817B74',
      'editorLineNumber.activeForeground': '#F26522',
      'editorCursor.foreground': '#F26522',

      // Selection & Highlight
      'editor.selectionBackground': '#F2652238',
      'editor.inactiveSelectionBackground': '#F265221F',
      'editor.selectionHighlightBackground': '#F2652226',
      'editor.wordHighlightBackground': '#F2652222',
      'editor.wordHighlightStrongBackground': '#F2652233',
      'editor.findMatchBackground': '#F2652255',
      'editor.findMatchHighlightBackground': '#F265222E',

      // Line highlight & guides
      'editor.lineHighlightBackground': '#18151270',
      'editor.lineHighlightBorder': '#302B2640',
      'editorIndentGuide.background': '#302B2655',
      'editorIndentGuide.activeBackground': '#494039',
      'editorRuler.foreground': '#302B26',
      'editorWhitespace.foreground': '#302B2660',

      // Widgets & Popovers (IntelliSense autocomplete, hover, find)
      'editorWidget.background': '#211B16',
      'editorWidget.border': '#302B26',
      'editorSuggestWidget.background': '#211B16',
      'editorSuggestWidget.border': '#302B26',
      'editorSuggestWidget.foreground': '#F5F3F0',
      'editorSuggestWidget.selectedBackground': '#351A0E',
      'editorSuggestWidget.highlightForeground': '#F26522',
      'editorHoverWidget.background': '#211B16',
      'editorHoverWidget.border': '#302B26',
      'editorHoverWidget.foreground': '#F5F3F0',

      // Bracket matching
      'editorBracketMatch.background': '#351A0E80',
      'editorBracketMatch.border': '#F26522',

      // Scrollbar
      'scrollbar.shadow': '#00000000',
      'scrollbarSlider.background': '#302B2680',
      'scrollbarSlider.hoverBackground': '#494039',
      'scrollbarSlider.activeBackground': '#F2652280',

      // Minimap
      'minimap.background': '#11100E',
      'minimapSlider.background': '#302B2655',
      'minimapSlider.hoverBackground': '#49403977',
      'minimapSlider.activeBackground': '#F2652266',

      // Diff editor
      'diffEditor.insertedTextBackground': '#22C55E24',
      'diffEditor.removedTextBackground': '#EF444424',
      'diffEditor.insertedLineBackground': '#22C55E14',
      'diffEditor.removedLineBackground': '#EF444414',
    },
  });

  // 2. Light Theme (Crisp White #FFFFFF with Warm Deep Orange #D94F0B)
  monaco.editor.defineTheme(MONACO_LIGHT_THEME, {
    base: 'vs',
    inherit: true,
    rules: [
      { token: '', foreground: '211C18', background: 'FFFFFF' },
      { token: 'comment', foreground: '958C83', fontStyle: 'italic' },
      { token: 'comment.doc', foreground: '958C83', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'D94F0B', fontStyle: 'bold' },
      { token: 'keyword.control', foreground: 'D94F0B', fontStyle: 'bold' },
      { token: 'keyword.operator', foreground: '625B54' },
      { token: 'operator', foreground: '625B54' },
      { token: 'string', foreground: 'B45309' },
      { token: 'string.escape', foreground: 'B94308' },
      { token: 'number', foreground: 'C2410C' },
      { token: 'regexp', foreground: 'C2410C' },
      { token: 'type', foreground: '2563EB' },
      { token: 'type.identifier', foreground: '2563EB' },
      { token: 'class', foreground: '2563EB', fontStyle: 'bold' },
      { token: 'interface', foreground: '2563EB' },
      { token: 'identifier', foreground: '211C18' },
      { token: 'variable', foreground: '211C18' },
      { token: 'variable.predefined', foreground: 'D94F0B' },
      { token: 'function', foreground: 'B94308' },
      { token: 'delimiter', foreground: '625B54' },
      { token: 'delimiter.bracket', foreground: '625B54' },
      { token: 'tag', foreground: 'D94F0B' },
      { token: 'attribute.name', foreground: '2563EB' },
      { token: 'attribute.value', foreground: 'B45309' },
      { token: 'meta', foreground: '958C83' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#211C18',
      'editorGutter.background': '#FAF9F7',
      'editorLineNumber.foreground': '#958C83',
      'editorLineNumber.activeForeground': '#D94F0B',
      'editorCursor.foreground': '#D94F0B',

      // Selection & Highlight
      'editor.selectionBackground': '#D94F0B26',
      'editor.inactiveSelectionBackground': '#D94F0B15',
      'editor.selectionHighlightBackground': '#D94F0B1A',
      'editor.wordHighlightBackground': '#D94F0B18',
      'editor.wordHighlightStrongBackground': '#D94F0B28',
      'editor.findMatchBackground': '#D94F0B40',
      'editor.findMatchHighlightBackground': '#D94F0B20',

      // Line highlight & guides
      'editor.lineHighlightBackground': '#F5F3F080',
      'editor.lineHighlightBorder': '#E8E3DD',
      'editorIndentGuide.background': '#E8E3DDAA',
      'editorIndentGuide.activeBackground': '#D6CEC5',
      'editorRuler.foreground': '#E8E3DD',
      'editorWhitespace.foreground': '#E8E3DD',

      // Widgets & Popovers
      'editorWidget.background': '#FFFFFF',
      'editorWidget.border': '#E8E3DD',
      'editorSuggestWidget.background': '#FFFFFF',
      'editorSuggestWidget.border': '#E8E3DD',
      'editorSuggestWidget.foreground': '#211C18',
      'editorSuggestWidget.selectedBackground': '#FFF0E6',
      'editorSuggestWidget.highlightForeground': '#D94F0B',
      'editorHoverWidget.background': '#FFFFFF',
      'editorHoverWidget.border': '#E8E3DD',
      'editorHoverWidget.foreground': '#211C18',

      // Bracket matching
      'editorBracketMatch.background': '#FFF0E6',
      'editorBracketMatch.border': '#D94F0B',

      // Scrollbar
      'scrollbar.shadow': '#00000000',
      'scrollbarSlider.background': '#E8E3DD80',
      'scrollbarSlider.hoverBackground': '#D6CEC5',
      'scrollbarSlider.activeBackground': '#D94F0B80',

      // Minimap
      'minimap.background': '#FAF9F7',
      'minimapSlider.background': '#E8E3DD55',
      'minimapSlider.hoverBackground': '#D6CEC577',
      'minimapSlider.activeBackground': '#D94F0B66',

      // Diff editor
      'diffEditor.insertedTextBackground': '#16A34A20',
      'diffEditor.removedTextBackground': '#DC262620',
      'diffEditor.insertedLineBackground': '#16A34A12',
      'diffEditor.removedLineBackground': '#DC262612',
    },
  });
};

export type MonacoThemePreference = 'global' | 'dark' | 'light';

/**
 * Returns the corresponding Monaco theme string based on current resolved theme and optional preference.
 */
export const getMonacoTheme = (
  resolvedTheme: 'dark' | 'light',
  preference?: MonacoThemePreference
): string => {
  if (preference === 'dark') return MONACO_DARK_THEME;
  if (preference === 'light') return MONACO_LIGHT_THEME;
  return resolvedTheme === 'dark' ? MONACO_DARK_THEME : MONACO_LIGHT_THEME;
};

// Eagerly pre-configure Monaco themes so they are defined prior to initial render
if (typeof window !== 'undefined') {
  try {
    loader.init().then((monaco) => {
      defineMonacoThemes(monaco);
    }).catch(() => {
      // Offline fallback: beforeMount handles on-demand registration
    });
  } catch {
    // Ignore early initialization errors
  }
}
