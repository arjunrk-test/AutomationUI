/** @type {import('tailwindcss').Config} */

function withOpacity(variableName) {
  return ({ opacityValue }) => {
    if (opacityValue !== undefined) {
      return `rgb(var(${variableName}) / ${opacityValue})`;
    }
    return `rgb(var(${variableName}))`;
  };
}

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: withOpacity('--color-canvas'),
        canvas: withOpacity('--color-canvas'),
        sidebar: withOpacity('--color-sidebar'),
        header: withOpacity('--color-header'),
        input: withOpacity('--color-input'),
        surface: {
          DEFAULT: withOpacity('--color-surface-1'),
          1: withOpacity('--color-surface-1'),
          2: withOpacity('--color-surface-2'),
          3: withOpacity('--color-surface-3'),
          secondary: withOpacity('--color-surface-2'),
          elevated: withOpacity('--color-surface-3'),
        },
        border: {
          DEFAULT: withOpacity('--color-border-subtle'),
          subtle: withOpacity('--color-border-subtle'),
          hover: withOpacity('--color-border-hover'),
          strong: withOpacity('--color-border-hover'),
        },
        text: {
          primary: withOpacity('--color-text-primary'),
          secondary: withOpacity('--color-text-secondary'),
          muted: withOpacity('--color-text-muted'),
        },
        primary: {
          DEFAULT: withOpacity('--color-accent'),
          hover: withOpacity('--color-accent-hover'),
          soft: withOpacity('--color-accent-subtle'),
        },
        accent: {
          DEFAULT: withOpacity('--color-accent'),
          hover: withOpacity('--color-accent-hover'),
          subtle: withOpacity('--color-accent-subtle'),
          border: withOpacity('--color-accent-border'),
        },
        success: {
          DEFAULT: withOpacity('--color-success'),
          subtle: withOpacity('--color-success-subtle'),
          border: withOpacity('--color-success-border'),
          text: withOpacity('--color-success-text'),
        },
        danger: {
          DEFAULT: withOpacity('--color-danger'),
          subtle: withOpacity('--color-danger-subtle'),
          border: withOpacity('--color-danger-border'),
          text: withOpacity('--color-danger-text'),
        },
        error: {
          DEFAULT: withOpacity('--color-danger'),
          subtle: withOpacity('--color-danger-subtle'),
          border: withOpacity('--color-danger-border'),
          text: withOpacity('--color-danger-text'),
        },
        warning: {
          DEFAULT: withOpacity('--color-warning'),
          subtle: withOpacity('--color-warning-subtle'),
          border: withOpacity('--color-warning-border'),
          text: withOpacity('--color-warning-text'),
        },
        info: {
          DEFAULT: withOpacity('--color-info'),
          subtle: withOpacity('--color-info-subtle'),
          border: withOpacity('--color-info-border'),
          text: withOpacity('--color-info-text'),
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '6px',
        md: '8px',
        lg: '10px',
        xl: '12px',
      },
      boxShadow: {
        elevated: '0 4px 20px -2px rgba(0, 0, 0, 0.45)',
        dropdown: '0 8px 30px rgba(0, 0, 0, 0.6)',
      },
    },
  },
  plugins: [],
};
