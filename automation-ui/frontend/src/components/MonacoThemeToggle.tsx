import React, { useState, useRef, useEffect } from 'react';
import { Globe, Moon, Sun, Check, ChevronDown } from 'lucide-react';
import { useTheme, MonacoThemePreference } from '../context/ThemeContext';

interface MonacoThemeToggleProps {
  variant?: 'segmented' | 'compact';
  className?: string;
}

export const MonacoThemeToggle: React.FC<MonacoThemeToggleProps> = ({
  variant = 'segmented',
  className = '',
}) => {
  const { monacoTheme, setMonacoTheme, resolvedTheme, resolvedMonacoTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const options: {
    value: MonacoThemePreference;
    label: string;
    description: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    {
      value: 'global',
      label: 'Global',
      description: `Follows app theme (${resolvedTheme})`,
      icon: Globe,
    },
    {
      value: 'dark',
      label: 'Dark',
      description: 'Obsidian charcoal & amber',
      icon: Moon,
    },
    {
      value: 'light',
      label: 'Light',
      description: 'Crisp cream & deep orange',
      icon: Sun,
    },
  ];

  if (variant === 'segmented') {
    return (
      <div
        className={`inline-flex items-center p-0.5 rounded-lg bg-surface-2 border border-border-subtle ${className}`}
        title={`Monaco Editor Theme: ${
          monacoTheme === 'global' ? `Global (${resolvedMonacoTheme})` : monacoTheme
        }`}
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const isSelected = monacoTheme === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMonacoTheme(opt.value)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer select-none ${
                isSelected
                  ? 'bg-surface-1 text-text-primary shadow-xs border border-border-subtle font-semibold'
                  : 'text-text-muted hover:text-text-primary border border-transparent hover:bg-surface-3/40'
              }`}
              title={opt.description}
            >
              <Icon
                className={`w-3 h-3 ${
                  isSelected
                    ? opt.value === 'dark'
                      ? 'text-amber-400'
                      : opt.value === 'light'
                      ? 'text-amber-500'
                      : 'text-accent'
                    : 'text-text-muted'
                }`}
              />
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  // Compact variant with popover
  const currentOption = options.find((o) => o.value === monacoTheme) || options[0];
  const CurrentIcon = currentOption.icon;

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono text-text-muted hover:text-text-primary hover:bg-surface-2 border border-border-subtle transition cursor-pointer"
        title="Change Monaco Editor Theme (Global / Dark / Light)"
      >
        <CurrentIcon className="w-3 h-3 text-accent" />
        <span>Theme: {currentOption.label}</span>
        <ChevronDown className="w-2.5 h-2.5 text-text-muted" />
      </button>

      {isOpen && (
        <div className="absolute right-0 bottom-full mb-1 sm:bottom-auto sm:top-full sm:mt-1 w-48 rounded-lg bg-surface-1 border border-border-strong shadow-2xl shadow-black/90 py-1 z-50 animate-scale-in">
          <div className="px-2.5 py-1 text-[10px] font-mono text-text-muted border-b border-border-subtle uppercase tracking-wider">
            Editor Theme
          </div>
          {options.map((opt) => {
            const Icon = opt.icon;
            const isSelected = monacoTheme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setMonacoTheme(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-left transition hover:bg-surface-2 cursor-pointer ${
                  isSelected ? 'text-text-primary font-medium bg-surface-2/60' : 'text-text-secondary'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-accent' : 'text-text-muted'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{opt.label}</div>
                    <div className="text-[10px] text-text-muted font-mono truncate">{opt.description}</div>
                  </div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-accent shrink-0 ml-1.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
