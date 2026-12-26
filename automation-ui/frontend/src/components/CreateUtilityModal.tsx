import React, { useState, useEffect, useMemo } from 'react';
import {
  Crosshair,
  Zap,
  Hash,
  Globe,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  Code2,
  FileCode2,
  BookOpen,
} from 'lucide-react';
import { Modal } from './Modal';
import { api } from '../api/client';
import { useToast } from './Toast';
import type { AddUtilityPayload, AddUtilityResult } from '../types';

interface CreateUtilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (result: AddUtilityResult) => void;
  initialType?: 'locator' | 'action' | 'constant' | 'url';
  existingCategories?: string[];
}

export const CreateUtilityModal: React.FC<CreateUtilityModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  initialType = 'locator',
  existingCategories = [],
}) => {
  const { toast } = useToast();

  const [itemType, setItemType] = useState<'locator' | 'action' | 'constant' | 'url'>(initialType);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');

  // Locator fields
  const [strategy, setStrategy] = useState<'getByRole' | 'getByLabel' | 'getByText' | 'getByPlaceholder' | 'getByTestId' | 'locator' | 'custom'>('getByRole');
  const [role, setRole] = useState('button');
  const [accessibleName, setAccessibleName] = useState('');
  const [exactMatch, setExactMatch] = useState(false);
  const [selectorValue, setSelectorValue] = useState('');
  const [customExpression, setCustomExpression] = useState('');

  // Action fields
  const [actionParams, setActionParams] = useState('page');
  const [actionDesc, setActionDesc] = useState('');
  const [actionBody, setActionBody] = useState(
    '  // Add step actions here\n  // e.g. await ELEMENTS.submitBtn(page).click();\n  await page.waitForLoadState(\'domcontentloaded\');'
  );

  // Constant fields
  const [constType, setConstType] = useState<'string' | 'number' | 'boolean' | 'json'>('string');
  const [constValue, setConstValue] = useState('');

  // URL fields
  const [urlPath, setUrlPath] = useState('');

  // UI status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewCopied, setPreviewCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setItemType(initialType);
    setName('');
    setCategory(existingCategories[0] || 'General');
    setIsCustomCategory(false);
    setCustomCategory('');
    setStrategy('getByRole');
    setRole('button');
    setAccessibleName('');
    setExactMatch(false);
    setSelectorValue('');
    setCustomExpression('');
    setActionParams('page');
    setActionDesc('');
    setActionBody(
      '  // Add step actions here\n  // e.g. await ELEMENTS.submitBtn(page).click();\n  await page.waitForLoadState(\'domcontentloaded\');'
    );
    setConstType('string');
    setConstValue('');
    setUrlPath('');
  }, [isOpen, initialType, existingCategories]);

  // Compute locator expression from strategy
  const computedLocatorExpression = useMemo((): string => {
    if (strategy === 'getByRole') {
      const opts: string[] = [];
      if (accessibleName.trim()) {
        opts.push(`name: ${JSON.stringify(accessibleName.trim())}`);
      }
      if (exactMatch) {
        opts.push(`exact: true`);
      }
      const optsStr = opts.length > 0 ? `, { ${opts.join(', ')} }` : '';
      return `page.getByRole(${JSON.stringify(role)}${optsStr})`;
    }
    if (strategy === 'getByLabel') {
      const optsStr = exactMatch ? `, { exact: true }` : '';
      return `page.getByLabel(${JSON.stringify(selectorValue.trim())}${optsStr})`;
    }
    if (strategy === 'getByText') {
      const optsStr = exactMatch ? `, { exact: true }` : '';
      return `page.getByText(${JSON.stringify(selectorValue.trim())}${optsStr})`;
    }
    if (strategy === 'getByPlaceholder') {
      return `page.getByPlaceholder(${JSON.stringify(selectorValue.trim())})`;
    }
    if (strategy === 'getByTestId') {
      return `page.getByTestId(${JSON.stringify(selectorValue.trim())})`;
    }
    if (strategy === 'locator') {
      return `page.locator(${JSON.stringify(selectorValue.trim())})`;
    }
    if (strategy === 'custom') {
      return customExpression.trim() || 'page.locator(...)';
    }
    return 'page.locator(...)';
  }, [strategy, role, accessibleName, exactMatch, selectorValue, customExpression]);

  // Target file name
  const targetFile = useMemo(() => {
    switch (itemType) {
      case 'locator':
        return 'utilities/globalElements.js';
      case 'action':
        return 'utilities/globalActions.js';
      case 'constant':
        return 'utilities/globalConstants.js';
      case 'url':
        return 'utilities/globalUrl.js';
    }
  }, [itemType]);

  const activeCategory = isCustomCategory ? customCategory.trim() : category;

  // Real-time generated code preview
  const previewCode = useMemo(() => {
    const cleanId = name.trim() || (itemType === 'action' ? 'myActionHelper' : 'myNewItem');
    const cat = activeCategory || 'Custom Category';

    if (itemType === 'locator') {
      return `// === Added to ${targetFile} ===\n// ${cat}\n/** @param {Page} page */\n${cleanId}: (page) => ${computedLocatorExpression},\n\n// === Usage in Test Files ===\nawait ELEMENTS.${cleanId}(page).click();`;
    }

    if (itemType === 'action') {
      const params = actionParams
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const paramsList = params.join(', ');
      const jsDocParams = params.map((p) => ` * @param {any} ${p}`).join('\n');
      const desc = actionDesc.trim() || `Helper action: ${cleanId}`;

      return `// === Added to ${targetFile} ===\n/**\n * ${desc}\n${jsDocParams}\n */\nexport async function ${cleanId}(${paramsList}) {\n${actionBody}\n}\n\n// === Usage in Test Files ===\nawait ${cleanId}(${paramsList});`;
    }

    if (itemType === 'constant') {
      let valOutput = JSON.stringify(constValue);
      if (constType === 'number') {
        valOutput = isNaN(Number(constValue)) ? '0' : String(Number(constValue));
      } else if (constType === 'boolean') {
        valOutput = constValue === 'true' ? 'true' : 'false';
      } else if (constType === 'json') {
        try {
          valOutput = JSON.stringify(JSON.parse(constValue), null, 2);
        } catch {
          valOutput = constValue || '{}';
        }
      }

      return `// === Added to ${targetFile} ===\n// ${cat}\n${cleanId}: ${valOutput},\n\n// === Usage in Test Files ===\nconst value = CONSTANTS.${cleanId};`;
    }

    if (itemType === 'url') {
      const pathVal = urlPath.trim() || '/p/Dashboard';
      const isTemplate = pathVal.includes('${');
      const formatted = isTemplate ? `\`${pathVal}\`` : `'${pathVal}'`;
      return `// === Added to ${targetFile} ===\n${cleanId}: ${formatted},\n\n// === Usage in Test Files ===\nawait page.goto(URLS.${cleanId});`;
    }

    return '';
  }, [itemType, name, activeCategory, targetFile, computedLocatorExpression, actionParams, actionDesc, actionBody, constType, constValue, urlPath]);

  const handleCopyPreview = () => {
    navigator.clipboard.writeText(previewCode);
    setPreviewCopied(true);
    setTimeout(() => setPreviewCopied(false), 2000);
    toast('Code snippet copied to clipboard', 'info');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Identifier name is required');
      return;
    }

    if (!/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(cleanName)) {
      setError('Identifier must contain only letters, numbers, _, and $ (cannot start with a number).');
      return;
    }

    let payload: AddUtilityPayload;

    if (itemType === 'locator') {
      if (strategy === 'getByRole' && !accessibleName.trim()) {
        setError('Please enter an accessible name or label for the role selector.');
        return;
      }
      if (['getByLabel', 'getByText', 'getByPlaceholder', 'getByTestId', 'locator'].includes(strategy) && !selectorValue.trim()) {
        setError(`Please enter the selector value for ${strategy}.`);
        return;
      }
      if (strategy === 'custom' && !customExpression.trim()) {
        setError('Please enter your custom Playwright locator expression.');
        return;
      }

      payload = {
        itemType: 'locator',
        name: cleanName,
        category: activeCategory,
        expression: computedLocatorExpression,
      };
    } else if (itemType === 'action') {
      payload = {
        itemType: 'action',
        name: cleanName,
        params: actionParams,
        description: actionDesc.trim() || undefined,
        body: actionBody,
      };
    } else if (itemType === 'constant') {
      let parsedValue: any = constValue;
      if (constType === 'number') {
        parsedValue = Number(constValue);
        if (isNaN(parsedValue)) {
          setError('Please provide a valid numeric value');
          return;
        }
      } else if (constType === 'boolean') {
        parsedValue = constValue === 'true';
      } else if (constType === 'json') {
        try {
          parsedValue = JSON.parse(constValue);
        } catch {
          setError('Invalid JSON syntax');
          return;
        }
      }

      payload = {
        itemType: 'constant',
        name: cleanName,
        category: activeCategory,
        value: parsedValue,
      };
    } else {
      // url
      if (!urlPath.trim()) {
        setError('Please specify a URL route or path expression.');
        return;
      }
      payload = {
        itemType: 'url',
        name: cleanName,
        pathValue: urlPath.trim(),
      };
    }

    setLoading(true);
    try {
      const result = await api.addUtilityItem(payload);
      toast(`Added "${cleanName}" to ${targetFile.split('/')[1]}`, 'success');
      onCreated(result);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add utility item');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Automation Framework Utility" maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-status-failed/10 border border-status-failed/30 text-status-failed text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold">Creation Error</p>
              <p className="mt-0.5 text-[11px] leading-relaxed">{error}</p>
            </div>
          </div>
        )}

        {/* Item Type Switcher */}
        <div>
          <label className="block text-xs font-semibold text-text-primary mb-1.5">
            Select Utility Type
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                id: 'locator',
                label: 'Locator',
                sub: 'globalElements.js',
                icon: Crosshair,
                color: 'text-accent',
              },
              {
                id: 'action',
                label: 'Shared Action',
                sub: 'globalActions.js',
                icon: Zap,
                color: 'text-amber-500',
              },
              {
                id: 'constant',
                label: 'Constant',
                sub: 'globalConstants.js',
                icon: Hash,
                color: 'text-emerald-500',
              },
              {
                id: 'url',
                label: 'App URL',
                sub: 'globalUrl.js',
                icon: Globe,
                color: 'text-blue-500',
              },
            ].map((t) => {
              const Icon = t.icon;
              const isSelected = itemType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setItemType(t.id as any);
                    setError(null);
                  }}
                  className={`p-2.5 rounded-lg border text-left transition select-none flex flex-col justify-between ${
                    isSelected
                      ? 'border-accent bg-accent-subtle/40 ring-1 ring-accent'
                      : 'border-border-subtle bg-surface-2/40 hover:bg-surface-2 hover:border-border-hover'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-4 h-4 ${t.color}`} />
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-accent" />}
                  </div>
                  <span className="text-xs font-semibold text-text-primary">{t.label}</span>
                  <span className="text-[10px] font-mono text-text-muted truncate mt-0.5">{t.sub}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Common Identifier Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-primary mb-1">
              Identifier Name <span className="text-status-failed">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                itemType === 'locator'
                  ? 'e.g. submitOrderButton'
                  : itemType === 'action'
                  ? 'e.g. confirmAccountUpdate'
                  : itemType === 'constant'
                  ? 'e.g. MAX_RETRY_TIMEOUT'
                  : 'e.g. USER_PROFILE_PAGE'
              }
              className="w-full bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary font-mono placeholder:text-text-muted focus:outline-none focus:border-accent"
              autoFocus
            />
            <p className="text-[10px] text-text-muted mt-1">JavaScript identifier (camelCase or UPPER_CASE)</p>
          </div>

          {/* Category (for locator and constant) */}
          {(itemType === 'locator' || itemType === 'constant') && (
            <div>
              <label className="block text-xs font-medium text-text-primary mb-1">
                Category Group
              </label>
              {!isCustomCategory ? (
                <div className="flex gap-1.5">
                  <select
                    value={category}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setIsCustomCategory(true);
                      } else {
                        setCategory(e.target.value);
                      }
                    }}
                    className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                  >
                    {existingCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ Add Custom Category...</option>
                  </select>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Enter category name..."
                    className="flex-1 bg-surface-2 border border-border-subtle rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setIsCustomCategory(false)}
                    className="px-2 py-1 text-xs text-text-muted hover:text-text-primary border border-border-subtle rounded-md"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 1. LOCATOR BUILDER */}
        {itemType === 'locator' && (
          <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-primary flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                Playwright Selector Strategy
              </span>
              <span className="text-[10px] text-accent font-medium">Recommended: getByRole</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { id: 'getByRole', label: 'getByRole', sub: 'Best Practice' },
                { id: 'getByLabel', label: 'getByLabel', sub: 'Form inputs' },
                { id: 'getByText', label: 'getByText', sub: 'Exact text' },
                { id: 'getByPlaceholder', label: 'getByPlaceholder', sub: 'Input prompt' },
                { id: 'getByTestId', label: 'getByTestId', sub: 'data-testid' },
                { id: 'locator', label: 'locator (CSS)', sub: 'CSS / XPath' },
                { id: 'custom', label: 'Custom', sub: 'Raw Expression' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStrategy(s.id as any)}
                  className={`p-2 rounded-md border text-left transition select-none ${
                    strategy === s.id
                      ? 'border-accent bg-surface-1 shadow-sm font-semibold text-accent'
                      : 'border-border-subtle bg-surface-1 text-text-secondary hover:border-border-hover'
                  }`}
                >
                  <p className="text-xs">{s.label}</p>
                  <p className="text-[10px] text-text-muted">{s.sub}</p>
                </button>
              ))}
            </div>

            {/* Inputs based on strategy */}
            {strategy === 'getByRole' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-text-secondary mb-1">
                    ARIA Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                  >
                    {[
                      'button',
                      'textbox',
                      'combobox',
                      'checkbox',
                      'radio',
                      'link',
                      'heading',
                      'tab',
                      'menuitem',
                      'dialog',
                      'switch',
                      'option',
                      'row',
                    ].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-text-secondary mb-1">
                    Accessible Name (Button Text / Label)
                  </label>
                  <input
                    type="text"
                    value={accessibleName}
                    onChange={(e) => setAccessibleName(e.target.value)}
                    placeholder="e.g. Save Account Changes"
                    className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {['getByLabel', 'getByText', 'getByPlaceholder', 'getByTestId', 'locator'].includes(strategy) && (
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  {strategy === 'locator' ? 'CSS Selector or XPath' : `${strategy} String Value`}
                </label>
                <input
                  type="text"
                  value={selectorValue}
                  onChange={(e) => setSelectorValue(e.target.value)}
                  placeholder={
                    strategy === 'locator'
                      ? 'e.g. button.primary-btn or div[data-account-id]'
                      : 'e.g. Account Number or Continue'
                  }
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
            )}

            {strategy === 'custom' && (
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Custom Playwright Locator Expression
                </label>
                <input
                  type="text"
                  value={customExpression}
                  onChange={(e) => setCustomExpression(e.target.value)}
                  placeholder="e.g. page.locator('.row').filter({ hasText: 'Pending' })"
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
              </div>
            )}

            {['getByRole', 'getByLabel', 'getByText'].includes(strategy) && (
              <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-text-secondary pt-0.5">
                <input
                  type="checkbox"
                  checked={exactMatch}
                  onChange={(e) => setExactMatch(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent accent-accent"
                />
                <span>Exact string match (strict case and whitespace)</span>
              </label>
            )}
          </div>
        )}

        {/* 2. ACTION BUILDER */}
        {itemType === 'action' && (
          <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Function Parameters
                </label>
                <input
                  type="text"
                  value={actionParams}
                  onChange={(e) => setActionParams(e.target.value)}
                  placeholder="page, accountId, status"
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                />
                <p className="text-[10px] text-text-muted mt-0.5">Comma-separated, starts with page</p>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Description / Documentation
                </label>
                <input
                  type="text"
                  value={actionDesc}
                  onChange={(e) => setActionDesc(e.target.value)}
                  placeholder="e.g. Selects single account and triggers sync"
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-text-secondary">
                  Action Steps Body
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActionBody((prev) => `${prev}\n  await page.waitForTimeout(1000);`)}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-surface-1 hover:bg-surface-2 border border-border-subtle text-text-secondary"
                  >
                    + Wait
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionBody((prev) => `${prev}\n  await page.waitForLoadState('networkidle');`)}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-surface-1 hover:bg-surface-2 border border-border-subtle text-text-secondary"
                  >
                    + NetworkIdle
                  </button>
                </div>
              </div>
              <textarea
                value={actionBody}
                onChange={(e) => setActionBody(e.target.value)}
                rows={4}
                className="w-full bg-surface-1 border border-border-subtle rounded-md p-2.5 text-xs font-mono text-text-primary leading-relaxed focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        )}

        {/* 3. CONSTANT BUILDER */}
        {itemType === 'constant' && (
          <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Value Type
                </label>
                <select
                  value={constType}
                  onChange={(e) => setConstType(e.target.value as any)}
                  className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent"
                >
                  <option value="string">String</option>
                  <option value="number">Number</option>
                  <option value="boolean">Boolean</option>
                  <option value="json">JSON Object / Array</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-text-secondary mb-1">
                  Constant Value
                </label>
                {constType === 'boolean' ? (
                  <div className="flex gap-4 pt-1">
                    <label className="flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                      <input
                        type="radio"
                        name="boolVal"
                        value="true"
                        checked={constValue === 'true'}
                        onChange={() => setConstValue('true')}
                        className="accent-accent"
                      />
                      <span>true</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-text-primary cursor-pointer">
                      <input
                        type="radio"
                        name="boolVal"
                        value="false"
                        checked={constValue === 'false'}
                        onChange={() => setConstValue('false')}
                        className="accent-accent"
                      />
                      <span>false</span>
                    </label>
                  </div>
                ) : constType === 'json' ? (
                  <textarea
                    value={constValue}
                    onChange={(e) => setConstValue(e.target.value)}
                    rows={3}
                    placeholder='{"key": "value"}'
                    className="w-full bg-surface-1 border border-border-subtle rounded-md p-2 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
                  />
                ) : (
                  <input
                    type={constType === 'number' ? 'number' : 'text'}
                    value={constValue}
                    onChange={(e) => setConstValue(e.target.value)}
                    placeholder={constType === 'number' ? 'e.g. 30000' : 'e.g. Test Value or Header'}
                    className="w-full bg-surface-1 border border-border-subtle rounded-md px-2.5 py-1.5 text-xs text-text-primary font-mono focus:outline-none focus:border-accent"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* 4. URL BUILDER */}
        {itemType === 'url' && (
          <div className="p-3.5 rounded-lg border border-border-subtle bg-surface-2/40 space-y-2">
            <label className="block text-xs font-medium text-text-primary">
              Application Route / Path Expression
            </label>
            <input
              type="text"
              value={urlPath}
              onChange={(e) => setUrlPath(e.target.value)}
              placeholder="e.g. /p/Accounts or ${BASE_URL}/p/Dashboard"
              className="w-full bg-surface-1 border border-border-subtle rounded-md px-3 py-1.5 text-xs font-mono text-text-primary focus:outline-none focus:border-accent"
            />
            <p className="text-[10px] text-text-muted">
              Use relative path or interpolate with <code>${'{BASE_URL}'}</code>.
            </p>
          </div>
        )}

        {/* Live Code Generation & Usage Preview */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-text-secondary flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-text-muted" />
              Live Code & Usage Preview
            </span>
            <button
              type="button"
              onClick={handleCopyPreview}
              className="flex items-center gap-1 text-[11px] text-text-muted hover:text-text-primary transition"
            >
              {previewCopied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span className="text-emerald-500 font-medium">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Snippet</span>
                </>
              )}
            </button>
          </div>
          <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/70 font-mono text-[11px] text-text-secondary overflow-x-auto whitespace-pre leading-relaxed select-text">
            {previewCode}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-2 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition shadow-sm disabled:opacity-60"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            <span>{loading ? 'Adding Item...' : `Add to ${targetFile.split('/')[1]}`}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
