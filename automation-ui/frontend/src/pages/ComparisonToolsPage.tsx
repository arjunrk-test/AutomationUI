import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  GitCompare,
  Braces,
  FileText,
  FileSpreadsheet,
  Image,
  ArrowRight,
  Sparkles,
  Upload,
  Split,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  RotateCcw,
  Code2,
  FolderOpen,
  Sliders,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../components/Toast';

type ToolId = 'json' | 'pdf' | 'excel' | 'screenshot' | 'word';

interface ComparisonTool {
  id: ToolId;
  title: string;
  badge: string;
  badgeColor: string;
  icon: React.FC<{ className?: string }>;
  description: string;
  supportedFormats: string[];
  keyFeatures: string[];
}

const TOOLS: ComparisonTool[] = [
  {
    id: 'json',
    title: 'JSON Compare',
    badge: 'Automation Ready',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: Braces,
    description: 'Verify syntax integrity, compare keys-only (structural schema) or keys-and-values against File Uploads baseline templates.',
    supportedFormats: ['.json', '.jsonl'],
    keyFeatures: ['Keys-Only Structure Match', 'Keys & Values Match', 'Syntax Error Detection', 'File Uploads Template Loading'],
  },
  {
    id: 'pdf',
    title: 'PDF Compare',
    badge: 'Automation Ready',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: FileText,
    description: 'Multi-method Text, Visual layout, Structural geometry, and Metadata comparison against baseline PDF documents.',
    supportedFormats: ['.pdf'],
    keyFeatures: ['Text extract diff', 'Pixel visual overlay', 'Structure & boxes', 'Metadata audit'],
  },
  {
    id: 'excel',
    title: 'Excel / CSV Compare',
    badge: 'Automation Ready',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: FileSpreadsheet,
    description: 'Cell-by-cell data, schema, and formula comparison across workbooks, worksheets, and CSV tabular datasets.',
    supportedFormats: ['.xlsx', '.xls', '.csv', '.tsv'],
    keyFeatures: ['Multi-Sheet Workbook Support', 'Key-Based Row Pairing', 'Numeric Tolerances', 'Interactive Grid Cell Diff'],
  },
  {
    id: 'word',
    title: 'Word / DOCX Compare',
    badge: 'Automation Ready',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: FileText,
    description: 'Multi-method Text, Structure, Table data, and Core Metadata comparison across Word documents (.docx, .doc).',
    supportedFormats: ['.docx', '.doc'],
    keyFeatures: ['Text unified diff', 'Table-by-table cell check', 'Paragraph hierarchy', 'Metadata audit'],
  },
  {
    id: 'screenshot',
    title: 'Screenshot / Visual Compare',
    badge: 'Automation Ready',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: Image,
    description: 'Pixel-by-pixel perceptual visual regression engine with color distance analysis, split-curtain slider, and bounding boxes.',
    supportedFormats: ['.png', '.jpg', '.jpeg', '.webp'],
    keyFeatures: ['Pixel & Color Matching', 'Split Curtain Slider', 'Cluster Bounding Boxes', 'Playwright Code Generator'],
  },
];

// Comparison helper for the UI (mirrors utilities/jsonCompare.js)
function runBrowserJsonComparison(
  actualStr: string,
  templateStr: string,
  mode: 'keys-only' | 'keys-and-values',
  options: { allowExtraKeys: boolean; checkTypes: boolean; ignoreCase: boolean }
) {
  // 1. Validate actual
  let actualObj: any;
  try {
    actualObj = JSON.parse(actualStr);
  } catch (err: any) {
    return {
      isValidJson: false,
      isValidTemplate: true,
      matched: false,
      mode,
      summary: `Invalid JSON in Actual Payload: ${err.message}`,
      differences: [{ path: 'root', type: 'syntax_error', message: err.message }],
      missingKeys: [],
      extraKeys: [],
      valueMismatches: [],
      typeMismatches: [],
    };
  }

  // 2. Validate template
  let templateObj: any;
  try {
    templateObj = JSON.parse(templateStr);
  } catch (err: any) {
    return {
      isValidJson: true,
      isValidTemplate: false,
      matched: false,
      mode,
      summary: `Invalid JSON in Template: ${err.message}`,
      differences: [{ path: 'template', type: 'syntax_error', message: err.message }],
      missingKeys: [],
      extraKeys: [],
      valueMismatches: [],
      typeMismatches: [],
    };
  }

  const missingKeys: string[] = [];
  const extraKeys: string[] = [];
  const typeMismatches: any[] = [];
  const valueMismatches: any[] = [];
  const differences: any[] = [];

  function getType(v: any) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v;
  }

  function traverse(actualNode: any, templateNode: any, pathStr: string) {
    const actType = getType(actualNode);
    const tplType = getType(templateNode);

    if (actType !== tplType) {
      typeMismatches.push({ path: pathStr || 'root', expectedType: tplType, actualType: actType });
      differences.push({
        path: pathStr || 'root',
        type: 'type_mismatch',
        expected: tplType,
        actual: actType,
        message: `Type mismatch: expected "${tplType}", got "${actType}"`,
      });
      return;
    }

    if (tplType === 'object') {
      const tplKeys = Object.keys(templateNode || {});
      const actKeys = Object.keys(actualNode || {});

      for (const k of tplKeys) {
        const next = pathStr ? `${pathStr}.${k}` : k;
        if (!(k in actualNode)) {
          missingKeys.push(next);
          differences.push({ path: next, type: 'missing_key', expected: `key "${k}"`, message: `Missing key: "${next}"` });
        } else {
          traverse(actualNode[k], templateNode[k], next);
        }
      }

      if (!options.allowExtraKeys) {
        for (const k of actKeys) {
          const next = pathStr ? `${pathStr}.${k}` : k;
          if (!tplKeys.includes(k)) {
            extraKeys.push(next);
            differences.push({ path: next, type: 'extra_key', actual: `key "${k}"`, message: `Unexpected key: "${next}"` });
          }
        }
      }
      return;
    }

    if (tplType === 'array') {
      if (mode === 'keys-only' && templateNode.length > 0) {
        const schema = templateNode[0];
        actualNode.forEach((item: any, idx: number) => {
          traverse(item, schema, `${pathStr}[${idx}]`);
        });
      } else if (mode === 'keys-and-values') {
        const max = Math.max(actualNode.length, templateNode.length);
        for (let i = 0; i < max; i++) {
          const cur = `${pathStr}[${i}]`;
          if (i >= actualNode.length) {
            differences.push({ path: cur, type: 'missing_key', message: `Array element missing at index ${i}` });
          } else if (i >= templateNode.length) {
            if (!options.allowExtraKeys) {
              differences.push({ path: cur, type: 'extra_key', message: `Extra element at index ${i}` });
            }
          } else {
            traverse(actualNode[i], templateNode[i], cur);
          }
        }
      }
      return;
    }

    // Primitives in keys-and-values mode
    if (mode === 'keys-and-values') {
      let equal = false;
      if (tplType === 'string' && options.ignoreCase) {
        equal = String(actualNode).toLowerCase() === String(templateNode).toLowerCase();
      } else {
        equal = actualNode === templateNode;
      }

      if (!equal) {
        valueMismatches.push({ path: pathStr, expected: templateNode, actual: actualNode });
        differences.push({
          path: pathStr,
          type: 'value_mismatch',
          expected: templateNode,
          actual: actualNode,
          message: `Expected ${JSON.stringify(templateNode)}, got ${JSON.stringify(actualNode)}`,
        });
      }
    }
  }

  traverse(actualObj, templateObj, '');

  const matched =
    missingKeys.length === 0 &&
    extraKeys.length === 0 &&
    typeMismatches.length === 0 &&
    valueMismatches.length === 0;

  return {
    isValidJson: true,
    isValidTemplate: true,
    matched,
    mode,
    missingKeys,
    extraKeys,
    typeMismatches,
    valueMismatches,
    differences,
    summary: matched
      ? `${mode === 'keys-only' ? 'Keys' : 'Keys & Values'} comparison PASSED: JSON completely matches template.`
      : `Comparison FAILED: ${missingKeys.length} missing, ${extraKeys.length} extra, ${typeMismatches.length} type mismatches, ${valueMismatches.length} value mismatches.`,
  };
}

interface SplitCurtainViewerProps {
  actualSrc: string;
  baselineSrc: string;
  sliderPos: number;
  onSliderChange: (pos: number) => void;
  leftLabel?: string;
  rightLabel?: string;
  altPrefix?: string;
  maxHeight?: string;
}

const SplitCurtainViewer: React.FC<SplitCurtainViewerProps> = ({
  actualSrc,
  baselineSrc,
  sliderPos,
  onSliderChange,
  leftLabel = 'Actual',
  rightLabel = 'Baseline',
  altPrefix = 'Image',
  maxHeight = '500px',
}) => {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const updatePosFromClientX = useCallback(
    (clientX: number) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const offsetX = clientX - rect.left;
      const clampedPercent = Math.max(0, Math.min(100, Math.round((offsetX / rect.width) * 100)));
      onSliderChange(clampedPercent);
    },
    [onSliderChange]
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    updatePosFromClientX(e.clientX);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      updatePosFromClientX(e.clientX);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches && e.touches[0]) {
      setIsDragging(true);
      updatePosFromClientX(e.touches[0].clientX);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isDragging && e.touches && e.touches[0]) {
      updatePosFromClientX(e.touches[0].clientX);
    }
  };

  useEffect(() => {
    if (!isDragging) return;

    const onGlobalMouseMove = (e: MouseEvent) => {
      updatePosFromClientX(e.clientX);
    };

    const onGlobalMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', onGlobalMouseMove);
    window.addEventListener('mouseup', onGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', onGlobalMouseMove);
      window.removeEventListener('mouseup', onGlobalMouseUp);
    };
  }, [isDragging, updatePosFromClientX]);

  return (
    <div className="flex flex-col items-center space-y-3 w-full">
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        className="relative w-full border border-border-subtle rounded-xl overflow-hidden bg-canvas select-none shadow-inner flex items-center justify-center cursor-ew-resize min-h-[320px]"
        style={{ maxHeight }}
      >
        {/* Baseline Image (Underneath) */}
        {baselineSrc ? (
          <img
            src={baselineSrc}
            alt={`${altPrefix} Baseline`}
            className="w-auto max-w-full max-h-[500px] object-contain select-none pointer-events-none block"
            draggable={false}
          />
        ) : (
          <div className="text-xs text-text-muted font-mono p-8">No Baseline Image Loaded</div>
        )}

        {/* Actual Image Overlaid with CSS Clip-Path */}
        {actualSrc && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
            style={{
              clipPath: `inset(0 ${100 - sliderPos}% 0 0)`,
            }}
          >
            <img
              src={actualSrc}
              alt={`${altPrefix} Actual`}
              className="w-auto max-w-full max-h-[500px] object-contain select-none pointer-events-none block"
              draggable={false}
            />
          </div>
        )}

        {/* Vertical Divider Hairline */}
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-accent z-20 pointer-events-none shadow-[0_0_12px_rgba(59,130,246,0.9)]"
          style={{ left: `${sliderPos}%` }}
        >
          <div
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-accent text-white flex items-center justify-center shadow-lg border-2 border-white text-xs font-bold pointer-events-auto cursor-ew-resize transition-transform ${
              isDragging ? 'scale-125 bg-accent-hover ring-4 ring-accent/30' : 'hover:scale-110'
            }`}
          >
            ↔
          </div>
        </div>

        {/* Badges */}
        <span className="absolute top-3 left-3 px-2 py-1 rounded bg-black/75 backdrop-blur-sm text-white font-mono text-[10px] z-10 border border-white/20 pointer-events-none shadow-md">
          {leftLabel} (Left)
        </span>
        <span className="absolute top-3 right-3 px-2 py-1 rounded bg-black/75 backdrop-blur-sm text-white font-mono text-[10px] z-10 border border-white/20 pointer-events-none shadow-md">
          {rightLabel} (Right)
        </span>

        {/* Tip */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-text-muted font-mono text-[9px] pointer-events-none border border-white/10 z-10">
          Click & drag anywhere or use slider below
        </div>
      </div>

      {/* Synchronized Range Slider Scrub Bar */}
      <div className="w-full max-w-md flex items-center gap-3 text-xs font-mono px-3 py-1.5 bg-surface-2/40 rounded-lg border border-border-subtle">
        <span className="text-text-muted text-[11px] shrink-0 font-medium">{leftLabel}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={sliderPos}
          onChange={(e) => onSliderChange(parseInt(e.target.value, 10))}
          className="flex-1 accent-accent cursor-pointer h-1.5 bg-surface-3 rounded-lg"
        />
        <span className="text-text-muted text-[11px] shrink-0 font-medium">{rightLabel}</span>
        <span className="text-accent font-semibold w-9 text-right text-[11px]">{sliderPos}%</span>
      </div>
    </div>
  );
};

export const ComparisonToolsPage: React.FC = () => {
  const { toast } = useToast();
  const [activeTool, setActiveTool] = useState<ToolId>('json');

  // JSON Comparison State
  const [comparisonMode, setComparisonMode] = useState<'keys-only' | 'keys-and-values'>('keys-only');
  const [allowExtraKeys, setAllowExtraKeys] = useState(false);
  const [checkTypes, setCheckTypes] = useState(true);
  const [ignoreCase, setIgnoreCase] = useState(false);

  // Inputs
  const [actualInput, setActualInput] = useState<string>(() =>
    JSON.stringify(
      {
        account: {
          accountNumber: 'ACC-892341',
          accountType: 'Individual',
          status: 'Active',
          currency: 'USD',
          holder: {
            fullName: 'Jane Example',
            email: 'jane@example.com',
            phone: '+10000000000',
            country: 'Exampleland',
          },
          preferences: {
            language: 'en',
            newsletter: true,
          },
          features: [
            {
              name: 'Notifications',
              enabled: true,
            },
          ],
        },
      },
      null,
      2
    )
  );

  const [templateInput, setTemplateInput] = useState<string>('');
  const [templatesList, setTemplatesList] = useState<Array<{ name: string; sizeBytes: number }>>([]);
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>('sample-account-template.json');
  const [comparisonResult, setComparisonResult] = useState<any>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // PDF Comparison State
  const [pdfTemplates, setPdfTemplates] = useState<Array<{ name: string; sizeBytes: number; formattedSize: string }>>([]);
  const [isLoadingPdfTemplates, setIsLoadingPdfTemplates] = useState(false);
  const [selectedPdfTemplate, setSelectedPdfTemplate] = useState<string>('');
  const [actualPdfSource, setActualPdfSource] = useState<'upload' | 'template'>('template');
  const [selectedActualPdf, setSelectedActualPdf] = useState<string>('');
  const [uploadedPdfFile, setUploadedPdfFile] = useState<File | null>(null);
  const [pdfActiveMethods, setPdfActiveMethods] = useState<string[]>(['text', 'visual', 'structure', 'metadata']);
  const [pdfFailFast, setPdfFailFast] = useState(false);
  const [pdfNormalizeWhitespace, setPdfNormalizeWhitespace] = useState(true);
  const [pdfIgnoreCase, setPdfIgnoreCase] = useState(false);
  const [pdfIgnoredPatterns, setPdfIgnoredPatterns] = useState('');
  const [pdfMaxDiffPercent, setPdfMaxDiffPercent] = useState(0.05);
  const [isComparingPdf, setIsComparingPdf] = useState(false);
  const [pdfComparisonResult, setPdfComparisonResult] = useState<any>(null);
  const [pdfSessionId, setPdfSessionId] = useState<string>('');
  const [pdfActiveTab, setPdfActiveTab] = useState<'visual' | 'text' | 'structure' | 'diffs'>('visual');
  const [currentVisualPage, setCurrentVisualPage] = useState(1);
  const [visualDisplayMode, setVisualDisplayMode] = useState<'slider' | 'side-by-side' | 'mask'>('slider');
  const [curtainSliderPos, setCurtainSliderPos] = useState(50);
  const [copiedPdfSnippet, setCopiedPdfSnippet] = useState(false);

  // Screenshot / Image Comparison State
  const [imageTemplates, setImageTemplates] = useState<Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string }>>([]);
  const [isLoadingImageTemplates, setIsLoadingImageTemplates] = useState(false);
  const [selectedImageTemplate, setSelectedImageTemplate] = useState<string>('');
  const [actualImageSource, setActualImageSource] = useState<'upload' | 'template'>('template');
  const [selectedActualImage, setSelectedActualImage] = useState<string>('');
  const [uploadedImageFile, setUploadedImageFile] = useState<File | null>(null);
  const [imageThreshold, setImageThreshold] = useState(0.1);
  const [imageMaxDiffPercent, setImageMaxDiffPercent] = useState(0.05);
  const [imageIncludeAA, setImageIncludeAA] = useState(false);
  const [imageAllowDimMismatch, setImageAllowDimMismatch] = useState(true);
  const [isComparingImage, setIsComparingImage] = useState(false);
  const [imageComparisonResult, setImageComparisonResult] = useState<any>(null);
  const [imageSessionId, setImageSessionId] = useState<string>('');
  const [imageDisplayMode, setImageDisplayMode] = useState<'curtain' | 'side-by-side' | 'mask'>('curtain');
  const [imageCurtainPos, setImageCurtainPos] = useState(50);
  const [copiedImageSnippet, setCopiedImageSnippet] = useState(false);

  // Excel / CSV Comparison State
  const [excelTemplates, setExcelTemplates] = useState<Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string }>>([]);
  const [isLoadingExcelTemplates, setIsLoadingExcelTemplates] = useState(false);
  const [selectedExcelTemplate, setSelectedExcelTemplate] = useState<string>('');
  const [actualExcelSource, setActualExcelSource] = useState<'upload' | 'template'>('template');
  const [selectedActualExcel, setSelectedActualExcel] = useState<string>('');
  const [uploadedExcelFile, setUploadedExcelFile] = useState<File | null>(null);
  const [excelMode, setExcelMode] = useState<'data' | 'headers-only'>('data');
  const [excelAllowExtraColumns, setExcelAllowExtraColumns] = useState(false);
  const [excelAllowExtraRows, setExcelAllowExtraRows] = useState(false);
  const [excelAllowExtraSheets, setExcelAllowExtraSheets] = useState(false);
  const [excelCheckTypes, setExcelCheckTypes] = useState(false);
  const [excelIgnoreCase, setExcelIgnoreCase] = useState(false);
  const [excelTrimWhitespace, setExcelTrimWhitespace] = useState(true);
  const [excelNumberTolerance, setExcelNumberTolerance] = useState(0);
  const [excelKeyColumns, setExcelKeyColumns] = useState('');
  const [excelIgnoredColumns, setExcelIgnoredColumns] = useState('');
  const [isComparingExcel, setIsComparingExcel] = useState(false);
  const [excelComparisonResult, setExcelComparisonResult] = useState<any>(null);
  const [excelActiveSheet, setExcelActiveSheet] = useState<string>('');
  const [excelActiveTab, setExcelActiveTab] = useState<'grid' | 'differences' | 'summary'>('grid');
  const [copiedExcelSnippet, setCopiedExcelSnippet] = useState(false);

  // Word / DOCX Comparison State
  const [wordTemplates, setWordTemplates] = useState<Array<{ name: string; extension: string; sizeBytes: number; formattedSize: string }>>([]);
  const [isLoadingWordTemplates, setIsLoadingWordTemplates] = useState(false);
  const [selectedWordTemplate, setSelectedWordTemplate] = useState<string>('');
  const [actualWordSource, setActualWordSource] = useState<'upload' | 'template'>('template');
  const [selectedActualWord, setSelectedActualWord] = useState<string>('');
  const [uploadedWordFile, setUploadedWordFile] = useState<File | null>(null);
  const [wordActiveMethods, setWordActiveMethods] = useState<string[]>(['text', 'structure', 'tables', 'metadata']);
  const [wordFailFast, setWordFailFast] = useState(false);
  const [wordNormalizeWhitespace, setWordNormalizeWhitespace] = useState(true);
  const [wordIgnoreCase, setWordIgnoreCase] = useState(false);
  const [wordIgnoredPatterns, setWordIgnoredPatterns] = useState('');
  const [wordNumberTolerance, setWordNumberTolerance] = useState(0);
  const [isComparingWord, setIsComparingWord] = useState(false);
  const [wordComparisonResult, setWordComparisonResult] = useState<any>(null);
  const [wordActiveTab, setWordActiveTab] = useState<'text' | 'tables' | 'differences' | 'metadata'>('text');
  const [copiedWordSnippet, setCopiedWordSnippet] = useState(false);

  const loadWordTemplates = useCallback(async () => {
    setIsLoadingWordTemplates(true);
    try {
      const res = await api.getWordTemplates();
      if (res && res.templates && res.templates.length > 0) {
        setWordTemplates(res.templates);
        setSelectedWordTemplate((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
        setSelectedActualWord((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
      } else {
        setWordTemplates([]);
      }
    } catch (err: any) {
      console.warn('Failed to load Word templates:', err);
    } finally {
      setIsLoadingWordTemplates(false);
    }
  }, []);

  const loadExcelTemplates = useCallback(async () => {
    setIsLoadingExcelTemplates(true);
    try {
      const res = await api.getExcelTemplates();
      if (res && res.templates && res.templates.length > 0) {
        setExcelTemplates(res.templates);
        setSelectedExcelTemplate((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
        setSelectedActualExcel((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
      } else {
        setExcelTemplates([]);
      }
    } catch (err: any) {
      console.warn('Failed to load excel templates:', err);
    } finally {
      setIsLoadingExcelTemplates(false);
    }
  }, []);

  const loadImageTemplates = useCallback(async () => {
    setIsLoadingImageTemplates(true);
    try {
      const res = await api.getImageTemplates();
      if (res && res.templates && res.templates.length > 0) {
        setImageTemplates(res.templates);
        setSelectedImageTemplate((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
        setSelectedActualImage((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
      } else {
        setImageTemplates([]);
      }
    } catch (err: any) {
      console.warn('Failed to load image templates:', err);
    } finally {
      setIsLoadingImageTemplates(false);
    }
  }, []);

  const loadPdfTemplates = useCallback(async () => {
    setIsLoadingPdfTemplates(true);
    try {
      const res = await api.getPdfTemplates();
      if (res && res.templates && res.templates.length > 0) {
        setPdfTemplates(res.templates);
        setSelectedPdfTemplate((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
        setSelectedActualPdf((prev) => (prev && res.templates.some((t) => t.name === prev) ? prev : res.templates[0].name));
      } else {
        setPdfTemplates([]);
      }
    } catch (err: any) {
      console.warn('Failed to load PDF templates:', err);
    } finally {
      setIsLoadingPdfTemplates(false);
    }
  }, []);

  // Fetch available templates from "File Uploads"
  useEffect(() => {
    api
      .getComparisonTemplates()
      .then((res) => {
        if (res.templates && res.templates.length > 0) {
          setTemplatesList(res.templates);
          const found = res.templates.find((t) => t.name === 'sample-account-template.json') || res.templates[0];
          setSelectedTemplateName(found.name);
          loadTemplateContent(found.name);
        }
      })
      .catch(() => {});

    loadPdfTemplates();
    loadImageTemplates();
    loadExcelTemplates();
    loadWordTemplates();
  }, [loadPdfTemplates, loadImageTemplates, loadExcelTemplates, loadWordTemplates]);

  useEffect(() => {
    if (activeTool === 'pdf' && pdfTemplates.length === 0) {
      loadPdfTemplates();
    }
    if (activeTool === 'screenshot' && imageTemplates.length === 0) {
      loadImageTemplates();
    }
    if (activeTool === 'excel' && excelTemplates.length === 0) {
      loadExcelTemplates();
    }
    if (activeTool === 'word' && wordTemplates.length === 0) {
      loadWordTemplates();
    }
  }, [activeTool, pdfTemplates.length, imageTemplates.length, excelTemplates.length, wordTemplates.length, loadPdfTemplates, loadImageTemplates, loadExcelTemplates, loadWordTemplates]);

  const loadTemplateContent = async (name: string) => {
    try {
      const res = await api.getComparisonTemplateContent(name);
      if (res.content) {
        setTemplateInput(res.content);
        setSelectedTemplateName(name);
      }
    } catch {
      toast(`Failed to load template "${name}"`, 'error');
    }
  };

  const handleTemplateSelect = (name: string) => {
    setSelectedTemplateName(name);
    loadTemplateContent(name);
  };

  // Run Manual UI Comparison
  const handleRunComparison = () => {
    const result = runBrowserJsonComparison(actualInput, templateInput, comparisonMode, {
      allowExtraKeys,
      checkTypes,
      ignoreCase,
    });
    setComparisonResult(result);
    if (result.matched) {
      toast('JSON Comparison Passed!', 'success');
    } else {
      toast('Discrepancies found in JSON structure/values', 'error');
    }
  };

  // Syntax Validation Checks
  const actualSyntaxStatus = useMemo(() => {
    if (!actualInput.trim()) return { valid: false, message: 'Empty input' };
    try {
      const parsed = JSON.parse(actualInput);
      const keysCount = typeof parsed === 'object' && parsed !== null ? Object.keys(parsed).length : 1;
      return { valid: true, message: `Valid JSON (${keysCount} root keys)` };
    } catch (e: any) {
      return { valid: false, message: e.message };
    }
  }, [actualInput]);

  const templateSyntaxStatus = useMemo(() => {
    if (!templateInput.trim()) return { valid: false, message: 'Empty input' };
    try {
      const parsed = JSON.parse(templateInput);
      const keysCount = typeof parsed === 'object' && parsed !== null ? Object.keys(parsed).length : 1;
      return { valid: true, message: `Valid JSON (${keysCount} root keys)` };
    } catch (e: any) {
      return { valid: false, message: e.message };
    }
  }, [templateInput]);

  // Copy Automation Code Snippet
  const automationCodeSnippet = useMemo(() => {
    return `import { test, expect } from '@playwright/test';
import { compareJson, assertJsonMatch } from '../utilities/jsonCompare';

test('Verify downloaded application JSON against template', async ({ page }) => {
  // 1. Download or retrieve JSON from API or Page Download event
  // const [download] = await Promise.all([
  //   page.waitForEvent('download'),
  //   page.click('#download-json-button'),
  // ]);
  // const downloadedJson = await download.path();

  // 2. Direct Assertion (throws descriptive error with missing/extra keys if failed)
  assertJsonMatch(downloadedJson, '${selectedTemplateName}', {
    mode: '${comparisonMode}',
    allowExtraKeys: ${allowExtraKeys},
  });

  // 3. Alternatively, inspect detailed comparison results programmatically:
  const result = compareJson(downloadedJson, '${selectedTemplateName}', {
    mode: '${comparisonMode}',
    allowExtraKeys: ${allowExtraKeys},
  });
  expect(result.isValidJson).toBe(true);
  expect(result.matched).toBe(true);
});`;
  }, [selectedTemplateName, comparisonMode, allowExtraKeys]);

  const handleCopySnippet = () => {
    navigator.clipboard.writeText(automationCodeSnippet);
    setCopiedSnippet(true);
    toast('Automation test snippet copied to clipboard', 'info');
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  // Run Manual PDF Comparison
  const handleRunPdfComparison = async () => {
    if (actualPdfSource === 'upload' && !uploadedPdfFile) {
      toast('Please upload an actual PDF file to compare', 'error');
      return;
    }
    if (!selectedPdfTemplate) {
      toast('Please select a baseline template PDF', 'error');
      return;
    }

    setIsComparingPdf(true);
    try {
      const formData = new FormData();
      if (actualPdfSource === 'upload' && uploadedPdfFile) {
        formData.append('actualFile', uploadedPdfFile);
      } else {
        formData.append('actualFileName', selectedActualPdf);
      }
      formData.append('templateFileName', selectedPdfTemplate);

      const patterns = pdfIgnoredPatterns
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);

      const options = {
        methods: pdfActiveMethods,
        failFast: pdfFailFast,
        maxPages: 10,
        textOptions: {
          normalizeWhitespace: pdfNormalizeWhitespace,
          ignoreCase: pdfIgnoreCase,
          ignoredPatterns: patterns,
        },
        visualOptions: {
          maxDiffPercent: pdfMaxDiffPercent,
          maxPages: 10,
        },
      };
      formData.append('options', JSON.stringify(options));

      const res = await api.runPdfComparison(formData);
      setPdfComparisonResult(res.result);
      setPdfSessionId(res.sessionId);
      setCurrentVisualPage(1);

      if (res.result.overallStatus === 'PASS') {
        toast('PDF Comparison Passed!', 'success');
      } else if (res.result.overallStatus === 'WARNING') {
        toast('PDF Comparison completed with warnings', 'info');
      } else {
        toast(`PDF Comparison: ${res.result.summary.message}`, 'error');
      }
    } catch (err: any) {
      toast(err.message || 'PDF Comparison failed', 'error');
    } finally {
      setIsComparingPdf(false);
    }
  };

  const pdfAutomationSnippet = useMemo(() => {
    return `import { test, expect } from '@playwright/test';
import { assertPdfMatch, comparePdf } from '../utilities/pdfCompare';

test('Verify downloaded PDF report matches baseline template', async ({ page }) => {
  // 1. Download or retrieve PDF from Application
  // const [download] = await Promise.all([
  //   page.waitForEvent('download'),
  //   page.click('#download-pdf-button'),
  // ]);
  // const downloadedPdf = await download.path();

  // 2. Direct Assertion (collects all differences and throws descriptive error if failed)
  await assertPdfMatch(downloadedPdf, '${selectedPdfTemplate || 'sample-report.pdf'}', {
    methods: ${JSON.stringify(pdfActiveMethods)},
    failFast: ${pdfFailFast},
    textOptions: {
      normalizeWhitespace: ${pdfNormalizeWhitespace},
      ignoreCase: ${pdfIgnoreCase},
    },
    visualOptions: {
      maxDiffPercent: ${pdfMaxDiffPercent},
    },
  });

  // 3. Alternatively, inspect detailed comparison results programmatically:
  const result = await comparePdf(downloadedPdf, '${selectedPdfTemplate || 'sample-report.pdf'}', {
    methods: ${JSON.stringify(pdfActiveMethods)},
  });
  expect(result.overallStatus).toBe('PASS');
});`;
  }, [selectedPdfTemplate, pdfActiveMethods, pdfFailFast, pdfNormalizeWhitespace, pdfIgnoreCase, pdfMaxDiffPercent]);

  const handleCopyPdfSnippet = () => {
    navigator.clipboard.writeText(pdfAutomationSnippet);
    setCopiedPdfSnippet(true);
    toast('PDF Automation test snippet copied to clipboard', 'info');
    setTimeout(() => setCopiedPdfSnippet(false), 2000);
  };

  // Run Manual Screenshot / Image Comparison
  const handleRunImageComparison = async () => {
    if (actualImageSource === 'upload' && !uploadedImageFile) {
      toast('Please upload an actual image file to compare', 'error');
      return;
    }
    if (!selectedImageTemplate) {
      toast('Please select a baseline reference template image', 'error');
      return;
    }

    setIsComparingImage(true);
    try {
      const formData = new FormData();
      if (actualImageSource === 'upload' && uploadedImageFile) {
        formData.append('actualFile', uploadedImageFile);
      } else {
        formData.append('actualFileName', selectedActualImage);
      }
      formData.append('templateFileName', selectedImageTemplate);

      const options = {
        threshold: imageThreshold,
        maxDiffPercent: imageMaxDiffPercent,
        includeAA: imageIncludeAA,
        allowDimensionMismatch: imageAllowDimMismatch,
      };
      formData.append('options', JSON.stringify(options));

      const res = await api.runImageComparison(formData);
      setImageComparisonResult(res.result);
      setImageSessionId(res.sessionId);

      if (res.result.overallStatus === 'PASS') {
        toast('Image Visual Comparison Passed!', 'success');
      } else if (res.result.overallStatus === 'WARNING') {
        toast('Image Comparison completed with minor visual shift warnings', 'info');
      } else {
        toast(`Image Comparison: ${res.result.summary.message}`, 'error');
      }
    } catch (err: any) {
      toast(err.message || 'Image comparison failed', 'error');
    } finally {
      setIsComparingImage(false);
    }
  };

  const imageAutomationSnippet = useMemo(() => {
    return `import { test, expect } from '@playwright/test';
import { assertImageMatch, compareScreenshot } from '../utilities/imageCompare';

test('Verify screen appearance matches visual baseline template', async ({ page }) => {
  // 1. Navigate to target application page or state
  // await page.goto('/dashboard');
  // await page.waitForLoadState('networkidle');

  // 2. Direct Screenshot Assertion (Pixel-by-pixel YIQ color distance comparison)
  await assertImageMatch(page, '${selectedImageTemplate || 'login-screen-baseline.png'}', {
    threshold: ${imageThreshold},
    maxDiffPercent: ${imageMaxDiffPercent},
    includeAA: ${imageIncludeAA},
  });

  // 3. Alternatively, assert on a specific UI component locator:
  // const card = page.locator('.dashboard-card');
  // await assertImageMatch(card, '${selectedImageTemplate || 'login-screen-baseline.png'}', { threshold: ${imageThreshold} });

  // 4. Or inspect detailed color shifts & cluster bounding boxes programmatically:
  const result = await compareScreenshot(page, '${selectedImageTemplate || 'login-screen-baseline.png'}', {
    threshold: ${imageThreshold},
  });
  expect(result.overallStatus).toBe('PASS');
  expect(result.metrics.diffPercent).toBeLessThanOrEqual(${imageMaxDiffPercent});
});`;
  }, [selectedImageTemplate, imageThreshold, imageMaxDiffPercent, imageIncludeAA]);

  const handleCopyImageSnippet = () => {
    navigator.clipboard.writeText(imageAutomationSnippet);
    setCopiedImageSnippet(true);
    toast('Image Automation test snippet copied to clipboard', 'info');
    setTimeout(() => setCopiedImageSnippet(false), 2000);
  };

  const actualImagePreviewUrl = useMemo(() => {
    if (actualImageSource === 'upload' && uploadedImageFile) {
      return URL.createObjectURL(uploadedImageFile);
    }
    if (selectedActualImage) {
      return api.getFileRawUrl(selectedActualImage);
    }
    return '';
  }, [actualImageSource, uploadedImageFile, selectedActualImage]);

  const templateImagePreviewUrl = useMemo(() => {
    if (selectedImageTemplate) {
      return api.getFileRawUrl(selectedImageTemplate);
    }
    return '';
  }, [selectedImageTemplate]);

  useEffect(() => {
    return () => {
      if (actualImagePreviewUrl && actualImagePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(actualImagePreviewUrl);
      }
    };
  }, [actualImagePreviewUrl]);

  // Excel / CSV Comparison Handler
  const handleRunExcelComparison = async () => {
    if (actualExcelSource === 'upload' && !uploadedExcelFile) {
      toast('Please upload an actual spreadsheet file to compare', 'error');
      return;
    }
    if (!selectedExcelTemplate) {
      toast('Please select a baseline template spreadsheet', 'error');
      return;
    }

    setIsComparingExcel(true);
    try {
      const formData = new FormData();
      if (actualExcelSource === 'upload' && uploadedExcelFile) {
        formData.append('actualFile', uploadedExcelFile);
      } else {
        formData.append('actualFileName', selectedActualExcel);
      }
      formData.append('templateFileName', selectedExcelTemplate);

      const keyCols = excelKeyColumns
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const ignCols = excelIgnoredColumns
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      formData.append(
        'options',
        JSON.stringify({
          mode: excelMode,
          allowExtraColumns: excelAllowExtraColumns,
          allowExtraRows: excelAllowExtraRows,
          allowExtraSheets: excelAllowExtraSheets,
          checkTypes: excelCheckTypes,
          ignoreCase: excelIgnoreCase,
          trimWhitespace: excelTrimWhitespace,
          numberTolerance: excelNumberTolerance,
          keyColumns: keyCols.length > 0 ? keyCols : null,
          ignoredColumns: ignCols,
        })
      );

      const res = await api.runExcelComparison(formData);
      setExcelComparisonResult(res.result);
      if (res.result.sheets && res.result.sheets.length > 0) {
        setExcelActiveSheet(res.result.sheets[0].sheetName);
      }

      if (res.result.overallStatus === 'PASS') {
        toast('Spreadsheet comparison PASSED: 100% equivalence', 'success');
      } else if (res.result.overallStatus === 'WARNING') {
        toast('Spreadsheet comparison completed with tolerated warnings', 'info');
      } else {
        toast(`Spreadsheet comparison FAILED: ${res.result.summary.criticalCount} critical discrepancy(ies)`, 'error');
      }
    } catch (err: any) {
      toast(`Comparison failed: ${err.message}`, 'error');
    } finally {
      setIsComparingExcel(false);
    }
  };

  const excelAutomationSnippet = useMemo(() => {
    const keyCols = excelKeyColumns
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const ignCols = excelIgnoredColumns
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const opts: any = {};
    if (excelMode !== 'data') opts.mode = excelMode;
    if (excelAllowExtraColumns) opts.allowExtraColumns = true;
    if (excelAllowExtraRows) opts.allowExtraRows = true;
    if (excelCheckTypes) opts.checkTypes = true;
    if (excelNumberTolerance > 0) opts.numberTolerance = excelNumberTolerance;
    if (keyCols.length > 0) opts.keyColumns = keyCols;
    if (ignCols.length > 0) opts.ignoredColumns = ignCols;

    const optsString = Object.keys(opts).length > 0 ? `, ${JSON.stringify(opts, null, 2)}` : '';

    return `import { test, expect } from '@playwright/test';
import { assertExcelMatch, compareDownloadedExcel } from '../utilities/excelCompare';

test('Verify downloaded financial export matches baseline template', async ({ page }) => {
  // 1. Intercept browser spreadsheet download event
  await page.goto('/reports/exports');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#export-excel-btn'),
  ]);

  // 2. High-level Assertion: Asserts 100% parity across sheets, columns, and data cells
  // Throws descriptive test error if status is not PASS
  await assertExcelMatch(download, '${selectedExcelTemplate || 'sample-test-data.xlsx'}'${optsString});
});`;
  }, [
    selectedExcelTemplate,
    excelMode,
    excelAllowExtraColumns,
    excelAllowExtraRows,
    excelCheckTypes,
    excelNumberTolerance,
    excelKeyColumns,
    excelIgnoredColumns,
  ]);

  const handleCopyExcelSnippet = () => {
    navigator.clipboard.writeText(excelAutomationSnippet);
    setCopiedExcelSnippet(true);
    toast('Excel Automation test snippet copied to clipboard', 'info');
    setTimeout(() => setCopiedExcelSnippet(false), 2000);
  };

  // Word / DOCX Comparison Handler
  const handleRunWordComparison = async () => {
    if (actualWordSource === 'upload' && !uploadedWordFile) {
      toast('Please upload an actual Word document to compare', 'error');
      return;
    }
    if (!selectedWordTemplate) {
      toast('Please select a baseline template Word document', 'error');
      return;
    }

    setIsComparingWord(true);
    try {
      const formData = new FormData();
      if (actualWordSource === 'upload' && uploadedWordFile) {
        formData.append('actualFile', uploadedWordFile);
      } else {
        formData.append('actualFileName', selectedActualWord);
      }
      formData.append('templateFileName', selectedWordTemplate);

      const patterns = wordIgnoredPatterns
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      formData.append(
        'options',
        JSON.stringify({
          methods: wordActiveMethods,
          failFast: wordFailFast,
          textOptions: {
            normalizeWhitespace: wordNormalizeWhitespace,
            ignoreCase: wordIgnoreCase,
            ignoredPatterns: patterns,
          },
          tableOptions: {
            numberTolerance: wordNumberTolerance,
            trimWhitespace: true,
            ignoreCase: wordIgnoreCase,
          },
        })
      );

      const res = await api.runWordComparison(formData);
      setWordComparisonResult(res.result);

      if (res.result.overallStatus === 'PASS') {
        toast('Word document comparison PASSED: 100% equivalence', 'success');
      } else if (res.result.overallStatus === 'WARNING') {
        toast('Word document comparison completed with tolerated warnings', 'info');
      } else {
        toast(`Word comparison FAILED: ${res.result.summary.criticalCount} critical discrepancy(ies)`, 'error');
      }
    } catch (err: any) {
      toast(`Word comparison failed: ${err.message}`, 'error');
    } finally {
      setIsComparingWord(false);
    }
  };

  const wordAutomationSnippet = useMemo(() => {
    const patterns = wordIgnoredPatterns
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const opts: any = {};
    if (wordActiveMethods.length < 4) opts.methods = wordActiveMethods;
    if (wordFailFast) opts.failFast = true;
    if (!wordNormalizeWhitespace) opts.textOptions = { ...(opts.textOptions || {}), normalizeWhitespace: false };
    if (wordIgnoreCase) opts.textOptions = { ...(opts.textOptions || {}), ignoreCase: true };
    if (patterns.length > 0) opts.textOptions = { ...(opts.textOptions || {}), ignoredPatterns: patterns };
    if (wordNumberTolerance > 0) opts.tableOptions = { ...(opts.tableOptions || {}), numberTolerance: wordNumberTolerance };

    const optsString = Object.keys(opts).length > 0 ? `, ${JSON.stringify(opts, null, 2)}` : '';

    return `import { test, expect } from '@playwright/test';
import { assertWordMatch, compareDownloadedWord } from '../utilities/wordCompare';

test('Verify downloaded Word contract matches baseline template', async ({ page }) => {
  // 1. Intercept browser document download event
  await page.goto('/agreements/contracts');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#download-docx-btn'),
  ]);

  // 2. High-level Assertion: Asserts 100% parity across text, tables, structure, and metadata
  // Throws descriptive test error if status is not PASS
  await assertWordMatch(download, '${selectedWordTemplate || 'sample-agreement.docx'}'${optsString});
});`;
  }, [
    selectedWordTemplate,
    wordActiveMethods,
    wordFailFast,
    wordNormalizeWhitespace,
    wordIgnoreCase,
    wordIgnoredPatterns,
    wordNumberTolerance,
  ]);

  const handleCopyWordSnippet = () => {
    navigator.clipboard.writeText(wordAutomationSnippet);
    setCopiedWordSnippet(true);
    toast('Word Automation test snippet copied to clipboard', 'info');
    setTimeout(() => setCopiedWordSnippet(false), 2000);
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 space-y-3.5 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle shrink-0">
        <div>
          <h1 className="text-base font-semibold text-text-primary tracking-tight flex items-center gap-2">
            <span>Comparison Tools</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-accent">
              Automation Utility & UI Tester
            </span>
          </h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Automated JSON structure verification and template diffing for Playwright test cases and manual inspection.
          </p>
        </div>

        {/* Tool Tabs */}
        <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg shrink-0 overflow-x-auto">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => setActiveTool(tool.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  isActive
                    ? 'bg-accent text-white shadow-sm border border-accent'
                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tool.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTool === 'json' ? (
        /* JSON COMPARISON WORKSPACE */
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-y-auto pr-1">
          {/* Top Configuration & Control Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
            {/* Left: Mode Selection */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-text-primary font-mono flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-accent" />
                <span>Comparison Mode:</span>
              </span>

              <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
                <button
                  onClick={() => setComparisonMode('keys-only')}
                  className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                    comparisonMode === 'keys-only'
                      ? 'bg-accent text-white shadow-xs'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                  title="Verify JSON keys and schema structure, ignoring primitive values"
                >
                  <Braces className="w-3 h-3" />
                  <span>Keys Only (Structure)</span>
                </button>
                <button
                  onClick={() => setComparisonMode('keys-and-values')}
                  className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1 ${
                    comparisonMode === 'keys-and-values'
                      ? 'bg-accent text-white shadow-xs'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                  title="Verify both keys and exact data values match the template"
                >
                  <Split className="w-3 h-3" />
                  <span>Keys & Values (Full Match)</span>
                </button>
              </div>

              {/* Toggles */}
              <label className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer select-none ml-2">
                <input
                  type="checkbox"
                  checked={allowExtraKeys}
                  onChange={(e) => setAllowExtraKeys(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent"
                />
                <span>Allow Extra Keys</span>
              </label>

              {comparisonMode === 'keys-and-values' && (
                <label className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ignoreCase}
                    onChange={(e) => setIgnoreCase(e.target.checked)}
                    className="rounded border-border-subtle text-accent focus:ring-accent"
                  />
                  <span>Ignore String Case</span>
                </label>
              )}
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleRunComparison}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer"
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>Run Comparison</span>
              </button>
            </div>
          </div>

          {/* Side-by-Side Payload & Template Inputs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-[340px]">
            {/* Left Box: Actual / Received JSON */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    1. Actual JSON (Downloaded / API Payload)
                  </span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                      actualSyntaxStatus.valid
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                    }`}
                  >
                    {actualSyntaxStatus.valid ? 'Valid JSON' : 'Syntax Error'}
                  </span>
                </div>

                <button
                  onClick={() => {
                    // Quick load malformed JSON to test error detection
                    setActualInput('{\n  "account": {\n    "accountNumber": "ACC-892341",\n  }\n}');
                  }}
                  className="text-[10px] text-text-muted hover:text-accent font-mono underline cursor-pointer"
                  title="Load a JSON snippet with a syntax error to test validation"
                >
                  Test Syntax Error
                </button>
              </div>

              <div className="flex-1 p-2 bg-canvas/40 flex flex-col">
                <textarea
                  value={actualInput}
                  onChange={(e) => setActualInput(e.target.value)}
                  placeholder="Paste downloaded or received JSON payload here..."
                  className="flex-1 w-full p-2.5 bg-surface-1 font-mono text-xs text-text-primary border border-border-subtle rounded-md resize-none focus:outline-none focus:border-accent"
                  rows={14}
                  spellCheck={false}
                />
              </div>

              <div className="px-3 py-1.5 bg-surface-2/20 border-t border-border-subtle text-[11px] font-mono text-text-muted flex items-center justify-between shrink-0">
                <span>{actualSyntaxStatus.message}</span>
                <span>{actualInput.length} chars</span>
              </div>
            </div>

            {/* Right Box: Template JSON from File Uploads */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono truncate">
                    2. Template JSON (File Uploads)
                  </span>
                </div>

                {/* Template Selector Dropdown */}
                {templatesList.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedTemplateName}
                      onChange={(e) => handleTemplateSelect(e.target.value)}
                      className="bg-surface-1 hover:bg-surface-2 text-text-primary font-mono text-xs rounded pl-2 pr-6 py-0.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer"
                    >
                      {templatesList.map((tpl) => (
                        <option key={tpl.name} value={tpl.name}>
                          File Uploads/{tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex-1 p-2 bg-canvas/40 flex flex-col">
                <textarea
                  value={templateInput}
                  onChange={(e) => setTemplateInput(e.target.value)}
                  placeholder="Paste or select template JSON from File Uploads..."
                  className="flex-1 w-full p-2.5 bg-surface-1 font-mono text-xs text-text-primary border border-border-subtle rounded-md resize-none focus:outline-none focus:border-accent"
                  rows={14}
                  spellCheck={false}
                />
              </div>

              <div className="px-3 py-1.5 bg-surface-2/20 border-t border-border-subtle text-[11px] font-mono text-text-muted flex items-center justify-between shrink-0">
                <span>File Uploads/{selectedTemplateName}</span>
                <span>{templateInput.length} chars</span>
              </div>
            </div>
          </div>

          {/* Comparison Results Section */}
          {comparisonResult && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3.5 shrink-0">
              {/* Status Header Banner */}
              <div
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                  comparisonResult.matched
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {comparisonResult.matched ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <p className="font-semibold text-sm">
                      {comparisonResult.matched ? 'Comparison Passed' : 'Comparison Discrepancies Found'}
                    </p>
                    <p className="text-[11px] text-text-secondary mt-0.5">{comparisonResult.summary}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                  <span className="px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary capitalize">
                    Mode: {comparisonResult.mode}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Syntax Status</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      comparisonResult.isValidJson ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {comparisonResult.isValidJson ? 'Valid JSON' : 'Malformed'}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Missing Keys</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      comparisonResult.missingKeys.length === 0 ? 'text-text-primary' : 'text-rose-400'
                    }`}
                  >
                    {comparisonResult.missingKeys.length} keys
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Unexpected Keys</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      comparisonResult.extraKeys.length === 0 ? 'text-text-primary' : 'text-amber-400'
                    }`}
                  >
                    {comparisonResult.extraKeys.length} keys
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Value Mismatches</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      comparisonResult.valueMismatches.length === 0 ? 'text-text-primary' : 'text-rose-400'
                    }`}
                  >
                    {comparisonResult.valueMismatches.length} items
                  </span>
                </div>
              </div>

              {/* Differences Breakdown Table */}
              {comparisonResult.differences.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-border-subtle">
                  <h3 className="text-xs font-semibold text-text-primary font-mono">
                    Detailed Discrepancies ({comparisonResult.differences.length})
                  </h3>
                  <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle overflow-hidden max-h-56 overflow-y-auto">
                    {comparisonResult.differences.map((diff: any, idx: number) => (
                      <div
                        key={idx}
                        className="px-3.5 py-2 text-xs flex items-center justify-between gap-3 bg-surface-1 hover:bg-surface-2/40 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-mono border uppercase shrink-0 ${
                              diff.type === 'missing_key'
                                ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                : diff.type === 'extra_key'
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                            }`}
                          >
                            {diff.type.replace('_', ' ')}
                          </span>
                          <span className="font-mono text-text-primary font-semibold truncate" title={diff.path}>
                            {diff.path}
                          </span>
                        </div>
                        <span className="text-text-secondary text-[11px] truncate max-w-sm" title={diff.message}>
                          {diff.message}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Playwright Automation Snippet Generator */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary font-mono">
                  Playwright Automation Utility Integration
                </h3>
              </div>
              <button
                onClick={handleCopySnippet}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition cursor-pointer"
              >
                {copiedSnippet ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-accent" />
                )}
                <span>{copiedSnippet ? 'Copied' : 'Copy Test Code'}</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Use the created <code className="text-accent font-mono font-semibold">utilities/jsonCompare.js</code>{' '}
              directly in your automated Playwright test specs to download, validate structure, and compare with your template:
            </p>

            <pre className="p-3.5 rounded-lg bg-canvas text-text-primary font-mono text-[11px] overflow-x-auto border border-border-subtle leading-relaxed">
              {automationCodeSnippet}
            </pre>
          </div>
        </div>
      ) : activeTool === 'pdf' ? (
        /* PDF COMPARISON STUDIO WORKSPACE */
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-y-auto pr-1">
          {/* Top Configuration & Control Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-col gap-3 shrink-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Active Methods Selector */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-text-primary font-mono flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                  <span>Comparison Methods:</span>
                </span>

                <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg flex-wrap">
                  {[
                    { id: 'text', label: 'Text & Content', icon: FileText },
                    { id: 'visual', label: 'Visual & Pixels', icon: Image },
                    { id: 'structure', label: 'Structural Geometry', icon: Layers },
                    { id: 'metadata', label: 'Metadata & Info', icon: Sliders },
                  ].map((m) => {
                    const active = pdfActiveMethods.includes(m.id);
                    const MIcon = m.icon;
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          if (active && pdfActiveMethods.length === 1) return; // Keep at least one
                          setPdfActiveMethods(
                            active ? pdfActiveMethods.filter((x) => x !== m.id) : [...pdfActiveMethods, m.id]
                          );
                        }}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                          active
                            ? 'bg-accent text-white shadow-xs'
                            : 'text-text-secondary hover:text-text-primary hover:bg-surface-3/40'
                        }`}
                        title={`Toggle ${m.label} method`}
                      >
                        <MIcon className="w-3 h-3" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRunPdfComparison}
                  disabled={isComparingPdf}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer ${
                    isComparingPdf ? 'opacity-60 cursor-not-allowed' : ''
                  }`}
                >
                  {isComparingPdf ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitCompare className="w-3.5 h-3.5" />
                  )}
                  <span>{isComparingPdf ? 'Comparing PDF...' : 'Run PDF Comparison'}</span>
                </button>
              </div>
            </div>

            {/* Sub-bar: Tolerances and Ignore Options */}
            <div className="pt-2 border-t border-border-subtle flex items-center gap-4 flex-wrap text-xs text-text-secondary">
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfNormalizeWhitespace}
                  onChange={(e) => setPdfNormalizeWhitespace(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent"
                />
                <span>Normalize Whitespace</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfIgnoreCase}
                  onChange={(e) => setPdfIgnoreCase(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent"
                />
                <span>Ignore Case</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={pdfFailFast}
                  onChange={(e) => setPdfFailFast(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-accent"
                />
                <span>Fail Fast</span>
              </label>

              <div className="flex items-center gap-1.5 ml-auto">
                <span className="text-[11px] font-mono text-text-muted">Ignored Patterns:</span>
                <input
                  type="text"
                  value={pdfIgnoredPatterns}
                  onChange={(e) => setPdfIgnoredPatterns(e.target.value)}
                  placeholder="e.g. \d{4}-\d{2}-\d{2}, INV-\d+"
                  className="w-48 px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary font-mono text-xs focus:outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-text-muted">Max Visual Diff:</span>
                <select
                  value={pdfMaxDiffPercent}
                  onChange={(e) => setPdfMaxDiffPercent(parseFloat(e.target.value))}
                  className="px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary font-mono text-xs focus:outline-none focus:border-accent"
                >
                  <option value={0.01}>0.01% (Strict)</option>
                  <option value={0.05}>0.05% (Standard)</option>
                  <option value={0.1}>0.10% (Tolerant)</option>
                  <option value={0.5}>0.50% (Loose)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Side-by-Side Document Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-[220px]">
            {/* Left Box: Actual PDF */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    1. Actual PDF (Application Output)
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-mono">
                  <button
                    onClick={() => setActualPdfSource('template')}
                    className={`px-2 py-0.5 rounded ${
                      actualPdfSource === 'template'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    From File Uploads
                  </button>
                  <button
                    onClick={() => setActualPdfSource('upload')}
                    className={`px-2 py-0.5 rounded ${
                      actualPdfSource === 'upload'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    Upload Local
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center">
                {actualPdfSource === 'template' ? (
                  <div className="space-y-2">
                    <label className="text-xs text-text-secondary font-mono">Select from File Uploads:</label>
                    <select
                      value={selectedActualPdf}
                      onChange={(e) => setSelectedActualPdf(e.target.value)}
                      disabled={isLoadingPdfTemplates || pdfTemplates.length === 0}
                      className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                    >
                      {pdfTemplates.length === 0 ? (
                        <option value="" disabled>
                          {isLoadingPdfTemplates ? 'Loading PDF templates...' : 'No PDF templates found in File Uploads'}
                        </option>
                      ) : (
                        pdfTemplates.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name} ({t.formattedSize})
                          </option>
                        ))
                      )}
                    </select>
                    <p className="text-[11px] text-text-muted font-mono">
                      Selected: File Uploads/{selectedActualPdf || 'None'}
                    </p>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-border-subtle hover:border-accent rounded-lg p-6 text-center flex flex-col items-center justify-center transition">
                    <Upload className="w-8 h-8 text-accent mb-2" />
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setUploadedPdfFile(e.target.files[0]);
                        }
                      }}
                      className="hidden"
                      id="actual-pdf-upload"
                    />
                    <label
                      htmlFor="actual-pdf-upload"
                      className="text-xs text-accent font-semibold hover:underline cursor-pointer"
                    >
                      {uploadedPdfFile ? uploadedPdfFile.name : 'Choose a local PDF or drag here'}
                    </label>
                    {uploadedPdfFile && (
                      <span className="text-[11px] text-text-muted font-mono mt-1">
                        {(uploadedPdfFile.size / 1024).toFixed(1)} KB
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Box: Baseline Template PDF */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    2. Baseline Template PDF (File Uploads)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={loadPdfTemplates}
                    disabled={isLoadingPdfTemplates}
                    title="Refresh templates from File Uploads"
                    className="p-1 hover:bg-surface-3 rounded text-text-muted hover:text-accent transition disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isLoadingPdfTemplates ? 'animate-spin' : ''}`} />
                  </button>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-2 text-text-muted border border-border-subtle">
                    {pdfTemplates.length} Templates
                  </span>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center space-y-2">
                <label className="text-xs text-text-secondary font-mono">Choose Baseline Template:</label>
                <select
                  value={selectedPdfTemplate}
                  onChange={(e) => setSelectedPdfTemplate(e.target.value)}
                  disabled={isLoadingPdfTemplates || pdfTemplates.length === 0}
                  className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                >
                  {pdfTemplates.length === 0 ? (
                    <option value="" disabled>
                      {isLoadingPdfTemplates ? 'Loading PDF templates...' : 'No PDF templates found in File Uploads'}
                    </option>
                  ) : (
                    pdfTemplates.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.formattedSize})
                      </option>
                    ))
                  )}
                </select>
                <p className="text-[11px] text-text-muted font-mono">
                  Target: File Uploads/{selectedPdfTemplate || 'None'}
                </p>
              </div>
            </div>
          </div>

          {/* PDF Comparison Results Section */}
          {pdfComparisonResult && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3.5 shrink-0">
              {/* Multi-State Status Banner */}
              <div
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 text-xs ${
                  pdfComparisonResult.overallStatus === 'PASS'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : pdfComparisonResult.overallStatus === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {pdfComparisonResult.overallStatus === 'PASS' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : pdfComparisonResult.overallStatus === 'WARNING' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <p className="font-semibold text-sm">
                      {pdfComparisonResult.overallStatus === 'PASS'
                        ? 'PDF Comparison Passed'
                        : pdfComparisonResult.overallStatus === 'WARNING'
                        ? 'PDF Comparison Completed with Warnings'
                        : 'PDF Comparison Discrepancies Found'}
                    </p>
                    <p className="text-[11px] text-text-secondary mt-0.5">
                      {pdfComparisonResult.summary.message}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                  <span className="px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary">
                    {pdfComparisonResult.executionTimeMs} ms
                  </span>
                  <span className="px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary uppercase font-bold">
                    Status: {pdfComparisonResult.overallStatus}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Text Match</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      pdfComparisonResult.methodResults?.text?.status === 'PASS'
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {pdfComparisonResult.methodResults?.text
                      ? `${pdfComparisonResult.methodResults.text.metrics.matchPercent}%`
                      : 'N/A'}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Visual Layout Diff</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      pdfComparisonResult.methodResults?.visual?.status === 'PASS'
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {pdfComparisonResult.methodResults?.visual
                      ? `${pdfComparisonResult.methodResults.visual.metrics.overallDiffPercent}%`
                      : 'N/A'}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Page Alignment</span>
                  <span className="text-xs font-semibold font-mono mt-1 text-text-primary">
                    {pdfComparisonResult.pageAlignment.alignedPairs.length} Aligned
                    {pdfComparisonResult.pageAlignment.insertedPages.length > 0 &&
                      ` (+${pdfComparisonResult.pageAlignment.insertedPages.length})`}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-surface-2 border border-border-subtle flex flex-col">
                  <span className="text-[10px] font-mono text-text-muted uppercase">Total Differences</span>
                  <span
                    className={`text-xs font-semibold font-mono mt-1 ${
                      pdfComparisonResult.summary.totalDifferences === 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {pdfComparisonResult.summary.totalDifferences} items
                  </span>
                </div>
              </div>

              {/* Result Tabs Switcher */}
              <div className="flex items-center gap-1 border-b border-border-subtle pb-2">
                {[
                  { id: 'visual', label: 'Visual Layout Diff', icon: Image },
                  { id: 'text', label: 'Text Diff Viewer', icon: FileText },
                  { id: 'structure', label: 'Structure & Metadata', icon: Layers },
                  { id: 'diffs', label: `Discrepancies (${pdfComparisonResult.differences.length})`, icon: GitCompare },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setPdfActiveTab(t.id as any)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                        pdfActiveTab === t.id
                          ? 'bg-accent/20 text-accent border border-accent/40'
                          : 'text-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: Visual Comparator */}
              {pdfActiveTab === 'visual' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-surface-2/40 p-2 rounded-lg border border-border-subtle text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCurrentVisualPage((p) => Math.max(1, p - 1))}
                        disabled={currentVisualPage <= 1}
                        className="px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono">
                        Page {currentVisualPage} of{' '}
                        {pdfComparisonResult.methodResults?.visual?.details?.visualPages?.length || 1}
                      </span>
                      <button
                        onClick={() =>
                          setCurrentVisualPage((p) =>
                            Math.min(
                              pdfComparisonResult.methodResults?.visual?.details?.visualPages?.length || 1,
                              p + 1
                            )
                          )
                        }
                        disabled={
                          currentVisualPage >=
                          (pdfComparisonResult.methodResults?.visual?.details?.visualPages?.length || 1)
                        }
                        className="px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      {[
                        { id: 'slider', label: 'Split-Curtain Slider', icon: Split },
                        { id: 'side-by-side', label: 'Side-by-Side', icon: Layers },
                        { id: 'mask', label: 'Diff Mask Overlay', icon: Eye },
                      ].map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            onClick={() => setVisualDisplayMode(m.id as any)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded transition cursor-pointer ${
                              visualDisplayMode === m.id
                                ? 'bg-accent text-white font-semibold shadow-sm'
                                : 'text-text-secondary hover:text-text-primary'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{m.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {pdfComparisonResult.methodResults?.visual?.details?.visualPages && (
                    <div className="flex flex-col items-center justify-center p-4 bg-canvas rounded-lg border border-border-subtle overflow-hidden">
                      {(() => {
                        const pageData =
                          pdfComparisonResult.methodResults.visual.details.visualPages.find(
                            (p: any) => p.page === currentVisualPage
                          ) || pdfComparisonResult.methodResults.visual.details.visualPages[0];

                        if (!pageData || !pageData.diffImageUrl) {
                          return (
                            <p className="text-xs text-text-muted font-mono py-8">
                              No visual discrepancy on Page {currentVisualPage} (0% pixel diff)
                            </p>
                          );
                        }

                        const actualSrc = pageData.actualImageUrl || '';
                        const templateSrc = pageData.templateImageUrl || '';

                        return (
                          <div className="flex flex-col items-center space-y-3 w-full">
                            {visualDisplayMode === 'slider' && (
                              <SplitCurtainViewer
                                actualSrc={actualSrc}
                                baselineSrc={templateSrc}
                                sliderPos={curtainSliderPos}
                                onSliderChange={setCurtainSliderPos}
                                leftLabel={`Actual (Page ${pageData.page})`}
                                rightLabel={`Template (Page ${pageData.templatePage})`}
                                altPrefix={`PDF Page ${pageData.page}`}
                              />
                            )}

                            {visualDisplayMode === 'side-by-side' && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-mono font-semibold text-text-primary text-center">
                                    Actual (Page {pageData.page})
                                  </p>
                                  <div className="border border-border-subtle rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                                    {actualSrc ? (
                                      <img
                                        src={actualSrc}
                                        alt={`Actual Page ${pageData.page}`}
                                        className="max-h-full max-w-full object-contain"
                                      />
                                    ) : (
                                      <span className="text-xs text-text-muted font-mono">Render unavailable</span>
                                    )}
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-mono font-semibold text-accent text-center">
                                    Visual Diff Overlay ({pageData.diffPercent}% diff)
                                  </p>
                                  <div className="border border-accent/40 rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                                    <img
                                      src={pageData.diffImageUrl}
                                      alt={`Diff Page ${pageData.page}`}
                                      className="max-h-full max-w-full object-contain"
                                    />
                                  </div>
                                </div>

                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-mono font-semibold text-text-primary text-center">
                                    Template (Page {pageData.templatePage})
                                  </p>
                                  <div className="border border-border-subtle rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                                    {templateSrc ? (
                                      <img
                                        src={templateSrc}
                                        alt={`Template Page ${pageData.templatePage}`}
                                        className="max-h-full max-w-full object-contain"
                                      />
                                    ) : (
                                      <span className="text-xs text-text-muted font-mono">Render unavailable</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                            {visualDisplayMode === 'mask' && (
                              <div className="space-y-2 flex flex-col items-center w-full">
                                <div className="relative border border-border-subtle shadow-md rounded-xl overflow-hidden max-h-[500px] bg-canvas p-2">
                                  <img
                                    src={pageData.diffImageUrl}
                                    alt={`Diff Page ${currentVisualPage}`}
                                    className="max-h-[500px] object-contain"
                                  />
                                </div>
                              </div>
                            )}

                            <p className="text-[11px] font-mono text-text-muted pt-1">
                              Page {pageData.page}: {pageData.diffPixels.toLocaleString()} mismatched pixels ({pageData.diffPercent}% variance)
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Line-by-Line Text Diff */}
              {pdfActiveTab === 'text' && (
                <div className="space-y-2">
                  {pdfComparisonResult.methodResults?.text?.details?.pageDiffs?.length > 0 ? (
                    <div className="space-y-3 max-h-80 overflow-y-auto font-mono text-xs">
                      {pdfComparisonResult.methodResults.text.details.pageDiffs.map((pd: any) => (
                        <div key={pd.page} className="border border-border-subtle rounded-lg p-3 bg-surface-2/20">
                          <p className="font-semibold text-text-primary text-[11px] mb-2 pb-1 border-b border-border-subtle">
                            Page {pd.page} Text Discrepancies ({pd.diffCount})
                          </p>
                          <div className="space-y-0.5 text-[11px]">
                            {pd.lineDiffs.map((part: any, i: number) => {
                              if (!part.added && !part.removed) return null;
                              return (
                                <div
                                  key={i}
                                  className={`p-1 rounded ${
                                    part.added
                                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                  }`}
                                >
                                  <span className="font-bold mr-1.5">{part.added ? '+ ' : '- '}</span>
                                  <span>{part.value}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-text-muted font-mono p-4 text-center">
                      100% text content matched across all pages.
                    </p>
                  )}
                </div>
              )}

              {/* Tab 3: Structure & Metadata */}
              {pdfActiveTab === 'structure' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/30 space-y-2">
                    <p className="font-semibold font-mono text-text-primary text-[11px]">Structural Metrics</p>
                    <div className="divide-y divide-border-subtle font-mono text-[11px]">
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Actual Page Count:</span>
                        <span className="text-text-primary">{pdfComparisonResult.actualDocument.pageCount}</span>
                      </div>
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Template Page Count:</span>
                        <span className="text-text-primary">{pdfComparisonResult.templateDocument.pageCount}</span>
                      </div>
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Structural Status:</span>
                        <span className="text-emerald-400 font-semibold">
                          {pdfComparisonResult.methodResults?.structure?.status || 'PASS'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/30 space-y-2">
                    <p className="font-semibold font-mono text-text-primary text-[11px]">Metadata Properties</p>
                    <div className="divide-y divide-border-subtle font-mono text-[11px]">
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Actual File Size:</span>
                        <span className="text-text-primary">
                          {(pdfComparisonResult.actualDocument.fileSizeBytes / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Template File Size:</span>
                        <span className="text-text-primary">
                          {(pdfComparisonResult.templateDocument.fileSizeBytes / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <div className="py-1 flex justify-between">
                        <span className="text-text-muted">Metadata Status:</span>
                        <span className="text-emerald-400 font-semibold">
                          {pdfComparisonResult.methodResults?.metadata?.status || 'PASS'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Discrepancies Table */}
              {pdfActiveTab === 'diffs' && (
                <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle overflow-hidden max-h-56 overflow-y-auto">
                  {pdfComparisonResult.differences.map((diff: any, idx: number) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2 text-xs flex items-center justify-between gap-3 bg-surface-1 hover:bg-surface-2/40 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-mono border uppercase shrink-0 ${
                            diff.severity === 'CRITICAL'
                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                          }`}
                        >
                          {diff.method} | {diff.severity}
                        </span>
                        <span className="font-mono text-text-primary font-semibold truncate">
                          {diff.category}
                        </span>
                      </div>
                      <span className="text-text-secondary text-[11px] truncate max-w-sm" title={diff.description}>
                        {diff.description}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Playwright Automation Snippet Generator for PDF */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary font-mono">
                  Playwright PDF Automation Integration
                </h3>
              </div>
              <button
                onClick={handleCopyPdfSnippet}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition cursor-pointer"
              >
                {copiedPdfSnippet ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-accent" />
                )}
                <span>{copiedPdfSnippet ? 'Copied' : 'Copy Test Code'}</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Use the unified <code className="text-accent font-mono font-semibold">utilities/pdfCompare.js</code>{' '}
              directly in your automated Playwright test specs to download, validate structure, text, and visual layout against baseline templates:
            </p>

            <pre className="p-3.5 rounded-lg bg-canvas text-text-primary font-mono text-[11px] overflow-x-auto border border-border-subtle leading-relaxed">
              {pdfAutomationSnippet}
            </pre>
          </div>
        </div>
      ) : activeTool === 'screenshot' ? (
        /* SCREENSHOT / IMAGE VISUAL REGRESSION STUDIO */
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-y-auto pr-1">
          {/* Top Configuration & Control Bar */}
          <div className="panel p-3 bg-surface-1 border border-border-subtle flex flex-col gap-3 shrink-0 rounded-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Left: Capabilities Header */}
              <div>
                <div className="flex items-center gap-2">
                  <Image className="w-4 h-4 text-accent" />
                  <h2 className="text-xs font-semibold text-text-primary font-mono uppercase tracking-wider">
                    Pixel & Color Visual Regression Studio
                  </h2>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-accent">
                    YIQ Perceptual Engine
                  </span>
                </div>
                <p className="text-[11px] text-text-secondary mt-0.5">
                  Pixel-by-pixel color distance evaluation, bounding-box cluster detection, and Playwright assertion generator.
                </p>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={loadImageTemplates}
                  disabled={isLoadingImageTemplates}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-2 hover:bg-surface-3 border border-border-subtle text-text-secondary hover:text-text-primary text-xs font-mono transition cursor-pointer"
                  title="Refresh baseline images from File Uploads directory"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingImageTemplates ? 'animate-spin text-accent' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                  onClick={handleRunImageComparison}
                  disabled={isComparingImage}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-accent hover:bg-accent-hover text-white transition text-xs font-semibold shadow-sm cursor-pointer ${
                    isComparingImage ? 'opacity-60 cursor-not-allowed' : ''
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isComparingImage ? 'animate-spin' : ''}`} />
                  <span>{isComparingImage ? 'Comparing Pixels...' : 'Run Visual Comparison'}</span>
                </button>
              </div>
            </div>

            {/* Threshold & Comparison Tuning Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2.5 border-t border-border-subtle text-xs">
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-text-muted font-mono">Perceptual Threshold:</span>
                  <span className="text-accent font-mono font-semibold">{imageThreshold.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.01"
                  max="0.50"
                  step="0.01"
                  value={imageThreshold}
                  onChange={(e) => setImageThreshold(parseFloat(e.target.value))}
                  className="w-full accent-accent cursor-pointer h-1.5 bg-surface-3 rounded-lg"
                />
                <span className="text-[10px] text-text-muted block">
                  {imageThreshold <= 0.05 ? 'Ultra-strict match' : imageThreshold <= 0.15 ? 'Balanced strict (standard)' : 'Forgiving / fuzzy match'}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-text-muted font-mono">Max Diff Tolerance:</span>
                  <span className="text-accent font-mono font-semibold">{(imageMaxDiffPercent * 100).toFixed(2)}%</span>
                </div>
                <input
                  type="range"
                  min="0.00"
                  max="1.00"
                  step="0.01"
                  value={imageMaxDiffPercent}
                  onChange={(e) => setImageMaxDiffPercent(parseFloat(e.target.value))}
                  className="w-full accent-accent cursor-pointer h-1.5 bg-surface-3 rounded-lg"
                />
                <span className="text-[10px] text-text-muted block">
                  {imageMaxDiffPercent === 0 ? 'Zero tolerance (0.00%)' : `Allow up to ${(imageMaxDiffPercent * 100).toFixed(2)}% diff area`}
                </span>
              </div>

              <div className="flex flex-col justify-center space-y-1 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-text-primary">
                  <input
                    type="checkbox"
                    checked={imageIncludeAA}
                    onChange={(e) => setImageIncludeAA(e.target.checked)}
                    className="rounded bg-surface-2 border-border-subtle text-accent focus:ring-0 cursor-pointer"
                  />
                  <span>Include Anti-Aliased Pixels</span>
                </label>
                <span className="text-[10px] text-text-muted leading-tight">
                  Leave unchecked to ignore minor font rasterization edge jitter
                </span>
              </div>

              <div className="flex flex-col justify-center space-y-1 pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-[11px] text-text-primary">
                  <input
                    type="checkbox"
                    checked={imageAllowDimMismatch}
                    onChange={(e) => setImageAllowDimMismatch(e.target.checked)}
                    className="rounded bg-surface-2 border-border-subtle text-accent focus:ring-0 cursor-pointer"
                  />
                  <span>Allow Dimension Mismatch</span>
                </label>
                <span className="text-[10px] text-text-muted leading-tight">
                  Auto-expands canvas to compare differently sized screens
                </span>
              </div>
            </div>
          </div>

          {/* Dual Selection Cards: Actual Screen vs Baseline Reference */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 shrink-0">
            {/* Panel 1: Actual Screen */}
            <div className="panel p-3.5 bg-surface-1 border border-border-subtle rounded-xl flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Upload className="w-3.5 h-3.5 text-accent" />
                  <span className="text-xs font-semibold text-text-primary font-mono">Actual Screen / Image</span>
                </div>
                <div className="flex items-center gap-1 bg-surface-2 p-0.5 rounded border border-border-subtle text-[11px]">
                  <button
                    onClick={() => setActualImageSource('template')}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      actualImageSource === 'template' ? 'bg-surface-1 text-text-primary shadow-sm font-semibold' : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    From File Uploads
                  </button>
                  <button
                    onClick={() => setActualImageSource('upload')}
                    className={`px-2 py-0.5 rounded transition cursor-pointer ${
                      actualImageSource === 'upload' ? 'bg-surface-1 text-text-primary shadow-sm font-semibold' : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    Upload File
                  </button>
                </div>
              </div>

              {actualImageSource === 'template' ? (
                <div className="space-y-2">
                  <select
                    value={selectedActualImage}
                    onChange={(e) => setSelectedActualImage(e.target.value)}
                    className="w-full text-xs font-mono bg-surface-2 border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary focus:outline-none focus:border-accent"
                  >
                    {imageTemplates.map((tpl) => (
                      <option key={tpl.name} value={tpl.name}>
                        {tpl.name} ({tpl.formattedSize})
                      </option>
                    ))}
                  </select>
                  {selectedActualImage && (
                    <div className="p-2 rounded-lg bg-surface-2/40 border border-border-subtle flex items-center justify-center h-36 overflow-hidden">
                      <img
                        src={api.getFileRawUrl(selectedActualImage)}
                        alt="Actual Preview"
                        className="max-h-full max-w-full object-contain rounded shadow-sm"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="border-2 border-dashed border-border-subtle hover:border-accent/50 rounded-lg p-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-surface-2/30 hover:bg-surface-2/60 transition h-36">
                    <Upload className="w-5 h-5 text-accent" />
                    <span className="text-xs text-text-primary font-medium">
                      {uploadedImageFile ? uploadedImageFile.name : 'Click or drop image file here'}
                    </span>
                    <span className="text-[10px] text-text-muted">Supports PNG, JPG, JPEG, WEBP, SVG</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setUploadedImageFile(e.target.files[0]);
                        }
                      }}
                    />
                  </label>
                  {uploadedImageFile && (
                    <p className="text-[11px] text-emerald-400 font-mono text-center">
                      Loaded: {uploadedImageFile.name} ({(uploadedImageFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Panel 2: Baseline Reference Template */}
            <div className="panel p-3.5 bg-surface-1 border border-border-subtle rounded-xl flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-accent" />
                  <span className="text-xs font-semibold text-text-primary font-mono">Baseline Reference Template</span>
                </div>
                <span className="text-[10px] font-mono text-text-muted">File Uploads/</span>
              </div>

              <div className="space-y-2">
                <select
                  value={selectedImageTemplate}
                  onChange={(e) => setSelectedImageTemplate(e.target.value)}
                  className="w-full text-xs font-mono bg-surface-2 border border-border-subtle rounded-lg px-2.5 py-2 text-text-primary focus:outline-none focus:border-accent"
                >
                  {imageTemplates.map((tpl) => (
                    <option key={tpl.name} value={tpl.name}>
                      {tpl.name} ({tpl.formattedSize})
                    </option>
                  ))}
                </select>

                {selectedImageTemplate && (
                  <div className="p-2 rounded-lg bg-surface-2/40 border border-border-subtle flex items-center justify-center h-36 overflow-hidden">
                    <img
                      src={api.getFileRawUrl(selectedImageTemplate)}
                      alt="Baseline Template Preview"
                      className="max-h-full max-w-full object-contain rounded shadow-sm"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Results Workspace (when comparison has run) */}
          {imageComparisonResult && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-4 shrink-0">
              {/* Status Header Banner */}
              <div
                className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  imageComparisonResult.overallStatus === 'PASS'
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : imageComparisonResult.overallStatus === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-rose-500/10 border-rose-500/30'
                }`}
              >
                <div className="flex items-center gap-3">
                  {imageComparisonResult.overallStatus === 'PASS' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : imageComparisonResult.overallStatus === 'WARNING' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-mono font-bold px-2 py-0.5 rounded border uppercase ${
                          imageComparisonResult.overallStatus === 'PASS'
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                            : imageComparisonResult.overallStatus === 'WARNING'
                            ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                        }`}
                      >
                        {imageComparisonResult.overallStatus}
                      </span>
                      <span className="text-xs font-semibold text-text-primary">
                        {imageComparisonResult.summary.message}
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Evaluated {imageComparisonResult.metrics.totalPixels.toLocaleString()} total pixels in{' '}
                      {imageComparisonResult.executionTimeMs} ms.
                    </p>
                  </div>
                </div>

                {/* Metric Summary Badges */}
                <div className="flex items-center gap-2 font-mono text-[11px] flex-wrap">
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle text-text-secondary">
                    Diff Pixels: <strong className="text-text-primary">{imageComparisonResult.metrics.diffPixels.toLocaleString()}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle text-text-secondary">
                    Diff Area: <strong className={imageComparisonResult.metrics.diffPercent > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                      {imageComparisonResult.metrics.diffPercent}%
                    </strong>
                  </span>
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle text-text-secondary">
                    Clusters: <strong className="text-text-primary">{imageComparisonResult.metrics.boundingBoxCount}</strong>
                  </span>
                </div>
              </div>

              {/* Visual Display Mode Controls */}
              <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                <div className="flex items-center gap-1.5 p-0.5 bg-surface-2 border border-border-subtle rounded-lg text-xs font-mono">
                  <button
                    onClick={() => setImageDisplayMode('curtain')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded transition cursor-pointer ${
                      imageDisplayMode === 'curtain'
                        ? 'bg-accent text-white font-semibold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Split className="w-3.5 h-3.5" />
                    <span>Split Curtain Slider</span>
                  </button>

                  <button
                    onClick={() => setImageDisplayMode('side-by-side')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded transition cursor-pointer ${
                      imageDisplayMode === 'side-by-side'
                        ? 'bg-accent text-white font-semibold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Side-by-Side</span>
                  </button>

                  <button
                    onClick={() => setImageDisplayMode('mask')}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded transition cursor-pointer ${
                      imageDisplayMode === 'mask'
                        ? 'bg-accent text-white font-semibold shadow-sm'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Diff Mask Only</span>
                  </button>
                </div>

                {imageDisplayMode === 'curtain' && (
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span className="text-text-muted text-[11px]">Curtain:</span>
                    <span className="text-accent font-semibold text-[11px]">{imageCurtainPos}%</span>
                  </div>
                )}
              </div>

              {/* View 1: Split Curtain Slider */}
              {imageDisplayMode === 'curtain' && (
                <SplitCurtainViewer
                  actualSrc={actualImagePreviewUrl}
                  baselineSrc={templateImagePreviewUrl}
                  sliderPos={imageCurtainPos}
                  onSliderChange={setImageCurtainPos}
                  leftLabel="Actual Screen"
                  rightLabel="Baseline Template"
                  altPrefix="Screenshot"
                />
              )}

              {/* View 2: Side-by-Side (Actual | Diff Overlay | Baseline) */}
              {imageDisplayMode === 'side-by-side' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-mono font-semibold text-text-primary text-center">
                      Actual Screen ({imageComparisonResult.actualImage.width}×{imageComparisonResult.actualImage.height})
                    </p>
                    <div className="border border-border-subtle rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                      {actualImagePreviewUrl ? (
                        <img
                          src={actualImagePreviewUrl}
                          alt="Actual Screen"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-text-muted font-mono">No Image</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-mono font-semibold text-accent text-center">
                      Visual Diff & Bounding Boxes
                    </p>
                    <div className="border border-accent/40 rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                      <img
                        src={api.getImageDiffUrl(imageSessionId)}
                        alt="Diff Overlay"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-mono font-semibold text-text-primary text-center">
                      Baseline Template ({imageComparisonResult.templateImage.width}×{imageComparisonResult.templateImage.height})
                    </p>
                    <div className="border border-border-subtle rounded-lg bg-canvas h-64 p-2 flex items-center justify-center overflow-hidden">
                      {templateImagePreviewUrl ? (
                        <img
                          src={templateImagePreviewUrl}
                          alt="Baseline Template"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-text-muted font-mono">No Template</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* View 3: Diff Mask Only */}
              {imageDisplayMode === 'mask' && (
                <div className="space-y-2">
                  <div className="border border-border-subtle rounded-xl bg-canvas p-4 flex items-center justify-center h-[420px] overflow-hidden">
                    <img
                      src={api.getImageDiffUrl(imageSessionId)}
                      alt="Visual Diff Mask"
                      className="max-h-full max-w-full object-contain rounded shadow-md"
                    />
                  </div>
                  <p className="text-[11px] text-text-muted text-center font-mono">
                    Red pixels represent color differences exceeding threshold {imageComparisonResult.optionsApplied.threshold}. Dashed boxes group cluster boundaries.
                  </p>
                </div>
              )}

              {/* Diagnostics: Peak Color Shift & Bounding Box Clusters */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-border-subtle">
                {/* Color Distance Inspection */}
                <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/30 space-y-2 font-mono text-[11px]">
                  <p className="font-semibold text-text-primary text-xs">Peak Color Shift Analysis</p>
                  {imageComparisonResult.metrics.peakActualRgb ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between py-1 border-b border-border-subtle">
                        <span className="text-text-muted">Expected Template Color:</span>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded border border-white/20 inline-block shrink-0 shadow-sm"
                            style={{ backgroundColor: imageComparisonResult.metrics.peakExpectedRgb }}
                          />
                          <span className="text-text-primary">{imageComparisonResult.metrics.peakExpectedRgb}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-border-subtle">
                        <span className="text-text-muted">Actual Screen Color:</span>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded border border-white/20 inline-block shrink-0 shadow-sm"
                            style={{ backgroundColor: imageComparisonResult.metrics.peakActualRgb }}
                          />
                          <span className="text-rose-400 font-semibold">{imageComparisonResult.metrics.peakActualRgb}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-text-muted">Peak Delta:</span>
                        <span className="text-text-primary font-semibold">{imageComparisonResult.metrics.maxColorDelta}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-emerald-400 py-3 text-center">
                      ✓ No color discrepancy detected. Exact pixel color equivalence.
                    </p>
                  )}
                </div>

                {/* Discrepancy Bounding Boxes */}
                <div className="p-3 rounded-lg border border-border-subtle bg-surface-2/30 space-y-2 font-mono text-[11px]">
                  <p className="font-semibold text-text-primary text-xs">
                    Discrepancy Regions ({imageComparisonResult.clusters ? imageComparisonResult.clusters.length : 0})
                  </p>
                  {imageComparisonResult.clusters && imageComparisonResult.clusters.length > 0 ? (
                    <div className="divide-y divide-border-subtle max-h-36 overflow-y-auto pr-1">
                      {imageComparisonResult.clusters.map((box: any, idx: number) => (
                        <div key={idx} className="py-1.5 flex justify-between items-center text-[10px]">
                          <span className="text-accent font-semibold">Cluster #{idx + 1}:</span>
                          <span className="text-text-secondary">
                            x: {box.x}, y: {box.y} ({box.width}×{box.height} px)
                          </span>
                          <span className="text-rose-400 font-semibold shrink-0">
                            {box.pixelCount?.toLocaleString() || '–'} px
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-emerald-400 py-3 text-center">
                      ✓ No cluster regions detected. Entire canvas matches within tolerance.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Playwright Automation Snippet Generator for Image */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary font-mono">
                  Playwright Screenshot & Image Assertion Integration
                </h3>
              </div>
              <button
                onClick={handleCopyImageSnippet}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition cursor-pointer"
              >
                {copiedImageSnippet ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-accent" />
                )}
                <span>{copiedImageSnippet ? 'Copied' : 'Copy Test Code'}</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Use the unified <code className="text-accent font-mono font-semibold">utilities/imageCompare.js</code>{' '}
              directly in your automated Playwright test specs to capture live screenshots, compare pixel-by-pixel against baseline templates, and assert visual layout:
            </p>

            <pre className="p-3.5 rounded-lg bg-canvas text-text-primary font-mono text-[11px] overflow-x-auto border border-border-subtle leading-relaxed">
              {imageAutomationSnippet}
            </pre>
          </div>
        </div>
      ) : activeTool === 'excel' ? (
        /* EXCEL & CSV SPREADSHEET COMPARISON STUDIO */
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-y-auto pr-1">
          {/* Top Options & Control Bar */}
          <div className="panel p-3.5 bg-surface-1 border border-border-subtle flex flex-col gap-3 shrink-0 rounded-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Mode Toggle */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-text-primary font-mono flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                  <span>Comparison Mode:</span>
                </span>

                <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg">
                  <button
                    onClick={() => setExcelMode('data')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                      excelMode === 'data'
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Full Data (Rows & Cells)</span>
                  </button>
                  <button
                    onClick={() => setExcelMode('headers-only')}
                    className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                      excelMode === 'headers-only'
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Headers Only (Schema)</span>
                  </button>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={handleRunExcelComparison}
                disabled={isComparingExcel}
                className="px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isComparingExcel ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                )}
                <span>{isComparingExcel ? 'Comparing Spreadsheets...' : 'Run Spreadsheet Comparison'}</span>
              </button>
            </div>

            {/* Tolerances & Option Checkboxes */}
            <div className="flex items-center gap-3 flex-wrap pt-2 border-t border-border-subtle text-xs font-mono">
              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary select-none">
                <input
                  type="checkbox"
                  checked={excelAllowExtraColumns}
                  onChange={(e) => setExcelAllowExtraColumns(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 accent-accent cursor-pointer"
                />
                <span>Allow Extra Columns</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary select-none">
                <input
                  type="checkbox"
                  checked={excelAllowExtraRows}
                  onChange={(e) => setExcelAllowExtraRows(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 accent-accent cursor-pointer"
                />
                <span>Allow Extra Rows</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary select-none">
                <input
                  type="checkbox"
                  checked={excelCheckTypes}
                  onChange={(e) => setExcelCheckTypes(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 accent-accent cursor-pointer"
                />
                <span>Strict Types</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary select-none">
                <input
                  type="checkbox"
                  checked={excelIgnoreCase}
                  onChange={(e) => setExcelIgnoreCase(e.target.checked)}
                  className="rounded border-border-subtle text-accent focus:ring-0 accent-accent cursor-pointer"
                />
                <span>Ignore Case</span>
              </label>

              <div className="flex items-center gap-1.5">
                <span className="text-text-muted">Num Tol:</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={excelNumberTolerance}
                  onChange={(e) => setExcelNumberTolerance(parseFloat(e.target.value) || 0)}
                  className="w-16 px-1.5 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <span className="text-text-muted shrink-0">Key Column(s):</span>
                <input
                  type="text"
                  placeholder="e.g. Account ID, Email"
                  value={excelKeyColumns}
                  onChange={(e) => setExcelKeyColumns(e.target.value)}
                  className="flex-1 px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                <span className="text-text-muted shrink-0">Ignored:</span>
                <input
                  type="text"
                  placeholder="e.g. Timestamp, RunId"
                  value={excelIgnoredColumns}
                  onChange={(e) => setExcelIgnoredColumns(e.target.value)}
                  className="flex-1 px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary text-xs"
                />
              </div>
            </div>
          </div>

          {/* Side-by-Side Source Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
            {/* Left Box: Actual Spreadsheet */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    1. Actual Spreadsheet (Application Export)
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-mono">
                  <button
                    onClick={() => setActualExcelSource('template')}
                    className={`px-2 py-0.5 rounded ${
                      actualExcelSource === 'template'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    From File Uploads
                  </button>
                  <button
                    onClick={() => setActualExcelSource('upload')}
                    className={`px-2 py-0.5 rounded ${
                      actualExcelSource === 'upload'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    Upload Local
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center">
                {actualExcelSource === 'template' ? (
                  <div className="space-y-2">
                    <label className="text-xs text-text-secondary font-mono">Select from File Uploads:</label>
                    <select
                      value={selectedActualExcel}
                      onChange={(e) => setSelectedActualExcel(e.target.value)}
                      disabled={isLoadingExcelTemplates || excelTemplates.length === 0}
                      className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                    >
                      {excelTemplates.length === 0 ? (
                        <option value="" disabled>
                          {isLoadingExcelTemplates ? 'Loading spreadsheet templates...' : 'No spreadsheet templates found'}
                        </option>
                      ) : (
                        excelTemplates.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name} ({t.formattedSize})
                          </option>
                        ))
                      )}
                    </select>
                    <p className="text-[11px] text-text-muted font-mono">
                      Selected: File Uploads/{selectedActualExcel || 'None'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-xs text-text-secondary font-mono">Upload local file (.xlsx, .xls, .csv, .tsv):</label>
                    <div className="border border-dashed border-border-subtle hover:border-accent/60 rounded-xl p-4 text-center bg-surface-2/30 transition">
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv,.tsv,.ods"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setUploadedExcelFile(e.target.files[0]);
                          }
                        }}
                        className="hidden"
                        id="actual-excel-upload"
                      />
                      <label
                        htmlFor="actual-excel-upload"
                        className="flex flex-col items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-5 h-5 text-accent" />
                        <span className="text-xs font-semibold text-text-primary">
                          {uploadedExcelFile ? uploadedExcelFile.name : 'Choose spreadsheet or drag & drop'}
                        </span>
                        <span className="text-[11px] text-text-muted">
                          {uploadedExcelFile
                            ? `${(uploadedExcelFile.size / 1024).toFixed(1)} KB`
                            : 'Excel .xlsx, .xls or CSV .csv up to 50MB'}
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Box: Baseline Template Spreadsheet */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    2. Baseline Template Spreadsheet (File Uploads)
                  </span>
                </div>

                <button
                  onClick={loadExcelTemplates}
                  disabled={isLoadingExcelTemplates}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary text-[11px] font-mono transition cursor-pointer"
                  title="Reload spreadsheet templates from File Uploads"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingExcelTemplates ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center space-y-2">
                <label className="text-xs text-text-secondary font-mono">Select baseline template:</label>
                <select
                  value={selectedExcelTemplate}
                  onChange={(e) => setSelectedExcelTemplate(e.target.value)}
                  disabled={isLoadingExcelTemplates || excelTemplates.length === 0}
                  className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                >
                  {excelTemplates.length === 0 ? (
                    <option value="" disabled>
                      {isLoadingExcelTemplates ? 'Loading templates...' : 'No templates found in File Uploads'}
                    </option>
                  ) : (
                    excelTemplates.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.formattedSize})
                      </option>
                    ))
                  )}
                </select>
                <p className="text-[11px] text-text-muted font-mono">
                  Gold standard: File Uploads/{selectedExcelTemplate || 'None'}
                </p>
              </div>
            </div>
          </div>

          {/* Results Section */}
          {excelComparisonResult && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-4 shrink-0">
              {/* Status Banner */}
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  excelComparisonResult.overallStatus === 'PASS'
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : excelComparisonResult.overallStatus === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-rose-500/10 border-rose-500/30'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 ${
                      excelComparisonResult.overallStatus === 'PASS'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : excelComparisonResult.overallStatus === 'WARNING'
                        ? 'bg-amber-500/20 text-amber-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}
                  >
                    {excelComparisonResult.overallStatus === 'PASS' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : excelComparisonResult.overallStatus === 'WARNING' ? (
                      <AlertTriangle className="w-5 h-5" />
                    ) : (
                      <XCircle className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-text-primary uppercase tracking-wide">
                        Status: {excelComparisonResult.overallStatus}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                          excelComparisonResult.matched
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {excelComparisonResult.matched ? 'MATCHED' : 'UNMATCHED'}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5 font-mono">
                      {excelComparisonResult.summary.message}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs text-text-muted shrink-0 flex-wrap">
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle">
                    Sheets: {excelComparisonResult.sheets.length}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle">
                    Cells: {excelComparisonResult.metrics.totalCellsChecked.toLocaleString()}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle">
                    Diffs: {excelComparisonResult.differences.length}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-surface-2 border border-border-subtle">
                    {excelComparisonResult.metrics.durationMs}ms
                  </span>
                </div>
              </div>

              {/* Multi-Sheet Selector Tabs */}
              {excelComparisonResult.sheets && excelComparisonResult.sheets.length > 0 && (
                <div className="flex items-center justify-between flex-wrap gap-2 border-b border-border-subtle pb-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-text-primary font-mono mr-1">Worksheets:</span>
                    {excelComparisonResult.sheets.map((s: any) => (
                      <button
                        key={s.sheetName}
                        onClick={() => setExcelActiveSheet(s.sheetName)}
                        className={`px-3 py-1 rounded-lg text-xs font-mono transition cursor-pointer flex items-center gap-1.5 border ${
                          excelActiveSheet === s.sheetName
                            ? 'bg-accent text-white border-accent shadow-xs'
                            : 'bg-surface-2 text-text-secondary hover:text-text-primary border-border-subtle'
                        }`}
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        <span>{s.sheetName}</span>
                        {s.mismatchedCellsCount > 0 ? (
                          <span className="px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                            {s.mismatchedCellsCount}
                          </span>
                        ) : (
                          <span className="text-emerald-400 text-[10px]">✓</span>
                        )}
                      </button>
                    ))}
                  </div>

                  {/* View Sub-Tabs */}
                  <div className="flex items-center gap-1 p-0.5 bg-surface-2 border border-border-subtle rounded-lg text-xs font-mono">
                    <button
                      onClick={() => setExcelActiveTab('grid')}
                      className={`px-2.5 py-1 rounded transition cursor-pointer ${
                        excelActiveTab === 'grid'
                          ? 'bg-surface-3 text-text-primary font-semibold shadow-xs'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      Grid Cell Diff
                    </button>
                    <button
                      onClick={() => setExcelActiveTab('differences')}
                      className={`px-2.5 py-1 rounded transition cursor-pointer flex items-center gap-1 ${
                        excelActiveTab === 'differences'
                          ? 'bg-surface-3 text-text-primary font-semibold shadow-xs'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      <span>Ledger</span>
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-300 text-[10px]">
                        {excelComparisonResult.differences.length}
                      </span>
                    </button>
                    <button
                      onClick={() => setExcelActiveTab('summary')}
                      className={`px-2.5 py-1 rounded transition cursor-pointer ${
                        excelActiveTab === 'summary'
                          ? 'bg-surface-3 text-text-primary font-semibold shadow-xs'
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      Architecture
                    </button>
                  </div>
                </div>
              )}

              {/* View 1: Grid Cell Diff */}
              {excelActiveTab === 'grid' && (() => {
                const currentSheet = excelComparisonResult.sheets.find(
                  (s: any) => s.sheetName === excelActiveSheet
                ) || excelComparisonResult.sheets[0];

                if (!currentSheet || !currentSheet.previewRows || currentSheet.previewRows.length === 0) {
                  return (
                    <div className="p-8 text-center text-text-muted font-mono text-xs border border-border-subtle rounded-xl bg-canvas">
                      No rows or data cells available for sheet &quot;{excelActiveSheet}&quot;
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    <div className="border border-border-subtle rounded-xl bg-canvas overflow-x-auto max-h-[440px]">
                      <table className="w-full text-[11px] font-mono border-collapse">
                        <thead className="bg-[#161b22] sticky top-0 z-10 text-text-muted border-b border-border-subtle">
                          <tr>
                            <th className="p-2 border-r border-border-subtle text-center w-12 font-semibold">Row</th>
                            {currentSheet.commonColumns.map((col: string, idx: number) => (
                              <th key={col} className="p-2 border-r border-border-subtle text-left font-semibold">
                                <span className="text-accent text-[10px] block font-normal">
                                  Col {String.fromCharCode(65 + (idx % 26))}
                                </span>
                                <span className="text-text-primary">{col}</span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {currentSheet.previewRows.map((row: any) => (
                            <tr key={row.rowNumber} className="hover:bg-surface-2/40 transition">
                              <td className="p-2 border-r border-border-subtle text-center text-text-muted bg-surface-1 font-semibold">
                                {row.rowNumber}
                              </td>
                              {row.cells.map((cell: any, cIdx: number) => {
                                const isMismatch = cell.status === 'mismatched';
                                const isWarning = cell.status === 'warning';

                                return (
                                  <td
                                    key={cIdx}
                                    className={`p-2 border-r border-border-subtle align-top ${
                                      isMismatch
                                        ? 'bg-rose-500/15 text-rose-300 font-semibold border-rose-500/40'
                                        : isWarning
                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                        : 'text-text-primary'
                                    }`}
                                    title={
                                      isMismatch
                                        ? `Mismatch! Expected: ${JSON.stringify(cell.expectedValue)} | Got: ${JSON.stringify(cell.actualValue)}`
                                        : undefined
                                    }
                                  >
                                    <div>{cell.actualValue !== null && cell.actualValue !== undefined ? String(cell.actualValue) : <span className="text-text-muted italic">&lt;empty&gt;</span>}</div>
                                    {isMismatch && (
                                      <div className="text-[10px] text-text-muted mt-0.5 line-through">
                                        exp: {cell.expectedValue !== null ? String(cell.expectedValue) : '<empty>'}
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-text-muted px-1">
                      <span>Showing first {currentSheet.previewRows.length} rows for sheet &quot;{currentSheet.sheetName}&quot;</span>
                      <div className="flex items-center gap-3">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded bg-emerald-500/30 border border-emerald-500" />
                          <span>Matched</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded bg-rose-500/30 border border-rose-500" />
                          <span>Mismatched Cell</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded bg-amber-500/30 border border-amber-500" />
                          <span>Numeric Tolerance</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* View 2: Differences Ledger */}
              {excelActiveTab === 'differences' && (
                <div className="space-y-2">
                  {excelComparisonResult.differences.length === 0 ? (
                    <div className="p-8 text-center text-emerald-400 font-mono text-xs border border-border-subtle rounded-xl bg-canvas">
                      ✓ No differences detected. 100% equivalence across all compared sheets.
                    </div>
                  ) : (
                    <div className="border border-border-subtle rounded-xl bg-canvas overflow-x-auto max-h-[440px]">
                      <table className="w-full text-[11px] font-mono border-collapse">
                        <thead className="bg-[#161b22] sticky top-0 z-10 text-text-muted border-b border-border-subtle">
                          <tr>
                            <th className="p-2 text-left">Category</th>
                            <th className="p-2 text-left">Severity</th>
                            <th className="p-2 text-left">Sheet</th>
                            <th className="p-2 text-left">Cell</th>
                            <th className="p-2 text-left">Column</th>
                            <th className="p-2 text-left">Expected</th>
                            <th className="p-2 text-left">Actual</th>
                            <th className="p-2 text-left">Description</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle text-text-secondary">
                          {excelComparisonResult.differences.map((d: any, idx: number) => (
                            <tr key={idx} className="hover:bg-surface-2/40">
                              <td className="p-2 font-semibold text-text-primary">{d.category}</td>
                              <td className="p-2">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    d.severity === 'CRITICAL'
                                      ? 'bg-rose-500/20 text-rose-400'
                                      : 'bg-amber-500/20 text-amber-400'
                                  }`}
                                >
                                  {d.severity}
                                </span>
                              </td>
                              <td className="p-2 text-accent">{d.sheet || '–'}</td>
                              <td className="p-2 font-bold text-text-primary">{d.cellAddress || (d.row ? `Row ${d.row}` : '–')}</td>
                              <td className="p-2">{d.column || '–'}</td>
                              <td className="p-2 text-emerald-400">{d.expected !== undefined ? JSON.stringify(d.expected) : '–'}</td>
                              <td className="p-2 text-rose-400">{d.actual !== undefined ? JSON.stringify(d.actual) : '–'}</td>
                              <td className="p-2 text-text-muted">{d.description}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* View 3: Architecture & Summary */}
              {excelActiveTab === 'summary' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
                  <div className="p-3.5 rounded-xl border border-border-subtle bg-surface-2/40 space-y-2">
                    <span className="font-semibold text-text-primary block">Actual Spreadsheet Architecture</span>
                    <div className="divide-y divide-border-subtle text-[11px]">
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Name:</span>
                        <span className="text-text-primary">{excelComparisonResult.actualDocument.fileName}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Format:</span>
                        <span className="text-accent uppercase font-bold">{excelComparisonResult.actualDocument.format}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Total Sheets:</span>
                        <span className="text-text-primary">{excelComparisonResult.actualDocument.totalSheets}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Sheet Names:</span>
                        <span className="text-text-primary">{excelComparisonResult.actualDocument.sheetNames.join(', ')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border-subtle bg-surface-2/40 space-y-2">
                    <span className="font-semibold text-text-primary block">Baseline Template Architecture</span>
                    <div className="divide-y divide-border-subtle text-[11px]">
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Name:</span>
                        <span className="text-text-primary">{excelComparisonResult.templateDocument.fileName}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Format:</span>
                        <span className="text-accent uppercase font-bold">{excelComparisonResult.templateDocument.format}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Total Sheets:</span>
                        <span className="text-text-primary">{excelComparisonResult.templateDocument.totalSheets}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Sheet Names:</span>
                        <span className="text-text-primary">{excelComparisonResult.templateDocument.sheetNames.join(', ')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Playwright Automation Snippet Generator for Excel */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary font-mono">
                  Playwright Excel & CSV Automation Integration
                </h3>
              </div>
              <button
                onClick={handleCopyExcelSnippet}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition cursor-pointer"
              >
                {copiedExcelSnippet ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-accent" />
                )}
                <span>{copiedExcelSnippet ? 'Copied' : 'Copy Test Code'}</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Use the unified <code className="text-accent font-mono font-semibold">utilities/excelCompare.js</code>{' '}
              directly in your automated Playwright test specs to download, validate sheet structure, column headers, and data cells against baseline templates:
            </p>

            <pre className="p-3.5 rounded-lg bg-canvas text-text-primary font-mono text-[11px] overflow-x-auto border border-border-subtle leading-relaxed">
              {excelAutomationSnippet}
            </pre>
          </div>
        </div>
      ) : activeTool === 'word' ? (
        /* WORD / DOCX DOCUMENT COMPARISON STUDIO */
        <div className="flex-1 min-h-0 flex flex-col space-y-3.5 overflow-y-auto pr-1">
          {/* Top Options & Control Bar */}
          <div className="panel p-3.5 bg-surface-1 border border-border-subtle flex flex-col gap-3 shrink-0 rounded-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Method Toggles */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-text-primary font-mono flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                  <span>Active Engines:</span>
                </span>

                <div className="flex items-center gap-1.5 flex-wrap text-xs font-mono">
                  {(['text', 'structure', 'tables', 'metadata'] as const).map((method) => {
                    const isChecked = wordActiveMethods.includes(method);
                    return (
                      <label
                        key={method}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer select-none transition ${
                          isChecked
                            ? 'bg-accent/15 border-accent/40 text-accent font-semibold'
                            : 'bg-surface-2 border-border-subtle text-text-muted hover:text-text-primary'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setWordActiveMethods((prev) => [...prev, method]);
                            } else {
                              if (wordActiveMethods.length > 1) {
                                setWordActiveMethods((prev) => prev.filter((m) => m !== method));
                              } else {
                                toast('At least one comparison method must remain enabled', 'error');
                              }
                            }
                          }}
                          className="hidden"
                        />
                        <span className="capitalize">{method}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={handleRunWordComparison}
                disabled={isComparingWord}
                className="px-4 py-2 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isComparingWord ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                <span>{isComparingWord ? 'Comparing Word Documents...' : 'Run Word Comparison'}</span>
              </button>
            </div>

            {/* Tolerances & Option Checkboxes */}
            <div className="pt-2.5 border-t border-border-subtle/60 flex flex-wrap items-center gap-4 text-xs font-mono">
              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary">
                <input
                  type="checkbox"
                  checked={wordNormalizeWhitespace}
                  onChange={(e) => setWordNormalizeWhitespace(e.target.checked)}
                  className="rounded bg-surface-2 border-border-subtle text-accent focus:ring-0 cursor-pointer"
                />
                <span>Normalize Whitespace</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary">
                <input
                  type="checkbox"
                  checked={wordIgnoreCase}
                  onChange={(e) => setWordIgnoreCase(e.target.checked)}
                  className="rounded bg-surface-2 border-border-subtle text-accent focus:ring-0 cursor-pointer"
                />
                <span>Ignore Case</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-text-secondary hover:text-text-primary">
                <input
                  type="checkbox"
                  checked={wordFailFast}
                  onChange={(e) => setWordFailFast(e.target.checked)}
                  className="rounded bg-surface-2 border-border-subtle text-accent focus:ring-0 cursor-pointer"
                />
                <span>Fail Fast</span>
              </label>

              <div className="flex items-center gap-1.5">
                <span className="text-text-muted">Table Numeric Tolerance:</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={wordNumberTolerance}
                  onChange={(e) => setWordNumberTolerance(parseFloat(e.target.value) || 0)}
                  className="w-16 px-1.5 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary text-xs"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                <span className="text-text-muted shrink-0">Ignored Regex:</span>
                <input
                  type="text"
                  placeholder="e.g. \\d{4}-\\d{2}-\\d{2}, ACC-\\d+"
                  value={wordIgnoredPatterns}
                  onChange={(e) => setWordIgnoredPatterns(e.target.value)}
                  className="flex-1 px-2 py-0.5 rounded bg-surface-2 border border-border-subtle text-text-primary text-xs"
                />
              </div>
            </div>
          </div>

          {/* Side-by-Side Source Panels */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 shrink-0">
            {/* Left Box: Actual Word Document */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    1. Actual Word Document (Application Export)
                  </span>
                </div>

                <div className="flex items-center gap-1 text-[11px] font-mono">
                  <button
                    onClick={() => setActualWordSource('template')}
                    className={`px-2 py-0.5 rounded ${
                      actualWordSource === 'template'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    From File Uploads
                  </button>
                  <button
                    onClick={() => setActualWordSource('upload')}
                    className={`px-2 py-0.5 rounded ${
                      actualWordSource === 'upload'
                        ? 'bg-accent/20 text-accent font-semibold border border-accent/30'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    Upload Local
                  </button>
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center">
                {actualWordSource === 'template' ? (
                  <div className="space-y-2">
                    <label className="text-xs text-text-secondary font-mono">Select from File Uploads:</label>
                    <select
                      value={selectedActualWord}
                      onChange={(e) => setSelectedActualWord(e.target.value)}
                      disabled={isLoadingWordTemplates || wordTemplates.length === 0}
                      className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                    >
                      {wordTemplates.length === 0 ? (
                        <option value="" disabled>
                          {isLoadingWordTemplates ? 'Loading Word templates...' : 'No Word templates found'}
                        </option>
                      ) : (
                        wordTemplates.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name} ({t.formattedSize})
                          </option>
                        ))
                      )}
                    </select>
                    <p className="text-[11px] text-text-muted font-mono">
                      Selected: File Uploads/{selectedActualWord || 'None'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-xs text-text-secondary font-mono">Upload local file (.docx, .doc):</label>
                    <div className="border border-dashed border-border-subtle hover:border-accent/60 rounded-xl p-4 text-center bg-surface-2/30 transition">
                      <input
                        type="file"
                        accept=".docx,.doc,.dotx,.docm"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setUploadedWordFile(e.target.files[0]);
                          }
                        }}
                        className="hidden"
                        id="actual-word-upload"
                      />
                      <label htmlFor="actual-word-upload" className="cursor-pointer flex flex-col items-center gap-1.5">
                        <Upload className="w-5 h-5 text-accent" />
                        <span className="text-xs font-semibold text-text-primary">
                          {uploadedWordFile ? uploadedWordFile.name : 'Click to browse Word document'}
                        </span>
                        <span className="text-[11px] text-text-muted">
                          {uploadedWordFile
                            ? `${(uploadedWordFile.size / 1024).toFixed(1)} KB`
                            : 'Supports .docx and .doc binary formats'}
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Box: Baseline Template Word Document */}
            <div className="panel border border-border-subtle rounded-xl flex flex-col bg-surface-1 overflow-hidden">
              <div className="px-3.5 py-2 bg-surface-2/40 border-b border-border-subtle flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-xs font-semibold text-text-primary font-mono">
                    2. Baseline Template Word Document
                  </span>
                </div>

                <button
                  onClick={loadWordTemplates}
                  disabled={isLoadingWordTemplates}
                  title="Reload Word templates"
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono text-text-muted hover:text-text-primary hover:bg-surface-2 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoadingWordTemplates ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-center space-y-2">
                <label className="text-xs text-text-secondary font-mono">
                  Select Baseline from &quot;File Uploads/&quot;:
                </label>
                <select
                  value={selectedWordTemplate}
                  onChange={(e) => setSelectedWordTemplate(e.target.value)}
                  disabled={isLoadingWordTemplates || wordTemplates.length === 0}
                  className="w-full bg-surface-2 hover:bg-surface-3 text-text-primary font-mono text-xs rounded-lg p-2.5 border border-border-subtle focus:outline-none focus:border-accent cursor-pointer disabled:opacity-50"
                >
                  {wordTemplates.length === 0 ? (
                    <option value="" disabled>
                      {isLoadingWordTemplates ? 'Loading Word templates...' : 'No Word templates found'}
                    </option>
                  ) : (
                    wordTemplates.map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name} ({t.formattedSize})
                      </option>
                    ))
                  )}
                </select>
                <p className="text-[11px] text-text-muted font-mono">
                  Baseline Path: File Uploads/{selectedWordTemplate || 'None'}
                </p>
              </div>
            </div>
          </div>

          {/* Results View */}
          {wordComparisonResult && (
            <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-4 shrink-0">
              {/* Overall Status Banner */}
              <div
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  wordComparisonResult.overallStatus === 'PASS'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : wordComparisonResult.overallStatus === 'WARNING'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                }`}
              >
                <div className="flex items-center gap-3">
                  {wordComparisonResult.overallStatus === 'PASS' ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                  ) : wordComparisonResult.overallStatus === 'WARNING' ? (
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                  ) : (
                    <XCircle className="w-5 h-5 shrink-0" />
                  )}
                  <div>
                    <span className="font-semibold text-sm block">
                      Word Document Status: {wordComparisonResult.overallStatus}
                    </span>
                    <span className="text-xs opacity-90">{wordComparisonResult.summary.message}</span>
                  </div>
                </div>

                {/* Per-Method Status Badges */}
                <div className="flex items-center gap-1.5 flex-wrap font-mono text-[11px]">
                  {Object.entries(wordComparisonResult.methods || {}).map(([mName, mData]: [string, any]) => (
                    <span
                      key={mName}
                      className={`px-2 py-0.5 rounded border capitalize ${
                        mData.status === 'PASS'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : mData.status === 'WARNING'
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : mData.status === 'FAIL'
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : 'bg-surface-2 border-border-subtle text-text-muted'
                      }`}
                    >
                      {mName}: {mData.status}
                    </span>
                  ))}
                </div>
              </div>

              {/* Metrics Summary Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-surface-2/40 border border-border-subtle space-y-1">
                  <span className="text-[11px] text-text-muted font-mono block">Paragraph Count</span>
                  <span className="text-sm font-semibold font-mono text-text-primary">
                    {wordComparisonResult.actualDocument.paragraphCount} vs {wordComparisonResult.templateDocument.paragraphCount}
                  </span>
                  <span className="text-[10px] text-text-muted block">Actual vs Baseline</span>
                </div>

                <div className="p-3 rounded-lg bg-surface-2/40 border border-border-subtle space-y-1">
                  <span className="text-[11px] text-text-muted font-mono block">Embedded Tables</span>
                  <span className="text-sm font-semibold font-mono text-text-primary">
                    {wordComparisonResult.actualDocument.tableCount} vs {wordComparisonResult.templateDocument.tableCount}
                  </span>
                  <span className="text-[10px] text-text-muted block">Tables Audited</span>
                </div>

                <div className="p-3 rounded-lg bg-surface-2/40 border border-border-subtle space-y-1">
                  <span className="text-[11px] text-text-muted font-mono block">Embedded Media</span>
                  <span className="text-sm font-semibold font-mono text-text-primary">
                    {wordComparisonResult.actualDocument.mediaCount} vs {wordComparisonResult.templateDocument.mediaCount}
                  </span>
                  <span className="text-[10px] text-text-muted block">Images / Attachments</span>
                </div>

                <div className="p-3 rounded-lg bg-surface-2/40 border border-border-subtle space-y-1">
                  <span className="text-[11px] text-text-muted font-mono block">Discrepancies / Time</span>
                  <span className="text-sm font-semibold font-mono text-text-primary">
                    {wordComparisonResult.summary.totalDifferences} diffs / {wordComparisonResult.metrics.durationMs}ms
                  </span>
                  <span className="text-[10px] text-rose-400 block">
                    {wordComparisonResult.summary.criticalCount} critical, {wordComparisonResult.summary.warningCount} warning
                  </span>
                </div>
              </div>

              {/* Sub-Views Tabs */}
              <div className="flex items-center gap-1.5 border-b border-border-subtle pb-2">
                <button
                  onClick={() => setWordActiveTab('text')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                    wordActiveTab === 'text'
                      ? 'bg-accent text-white font-semibold shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Unified Text Diff</span>
                </button>

                <button
                  onClick={() => setWordActiveTab('tables')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                    wordActiveTab === 'tables'
                      ? 'bg-accent text-white font-semibold shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Table Data Diff ({wordComparisonResult.tables?.actual?.length || 0})</span>
                </button>

                <button
                  onClick={() => setWordActiveTab('differences')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                    wordActiveTab === 'differences'
                      ? 'bg-accent text-white font-semibold shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Differences Ledger ({wordComparisonResult.differences?.length || 0})</span>
                </button>

                <button
                  onClick={() => setWordActiveTab('metadata')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono transition cursor-pointer ${
                    wordActiveTab === 'metadata'
                      ? 'bg-accent text-white font-semibold shadow-xs'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Properties & Metadata</span>
                </button>
              </div>

              {/* View 1: Unified Text Diff */}
              {wordActiveTab === 'text' && (
                <div className="space-y-2">
                  <div className="p-3.5 rounded-xl border border-border-subtle bg-canvas font-mono text-xs overflow-x-auto max-h-96 space-y-1">
                    {wordComparisonResult.textDiffBlocks && wordComparisonResult.textDiffBlocks.length > 0 ? (
                      wordComparisonResult.textDiffBlocks.map((block: any, idx: number) => {
                        if (block.added) {
                          return (
                            <div key={idx} className="bg-emerald-500/15 text-emerald-300 px-2 py-1 rounded border-l-2 border-emerald-500 whitespace-pre-wrap">
                              <span className="font-bold mr-2 text-emerald-400 select-none">+</span>
                              {block.value}
                            </div>
                          );
                        }
                        if (block.removed) {
                          return (
                            <div key={idx} className="bg-rose-500/15 text-rose-300 px-2 py-1 rounded border-l-2 border-rose-500 whitespace-pre-wrap line-through">
                              <span className="font-bold mr-2 text-rose-400 select-none">-</span>
                              {block.value}
                            </div>
                          );
                        }
                        return (
                          <div key={idx} className="text-text-secondary px-2 py-0.5 whitespace-pre-wrap">
                            <span className="mr-2 text-text-muted select-none">&nbsp;</span>
                            {block.value}
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-6 text-emerald-400">
                        ✓ All extracted text paragraphs match 100% identically!
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* View 2: Table Data Diff */}
              {wordActiveTab === 'tables' && (
                <div className="space-y-4">
                  {wordComparisonResult.tables && (wordComparisonResult.tables.actual?.length > 0 || wordComparisonResult.tables.template?.length > 0) ? (
                    <div className="space-y-4">
                      {wordComparisonResult.tables.actual.map((tbl: any, idx: number) => {
                        const tplTbl = wordComparisonResult.tables.template[idx];
                        return (
                          <div key={idx} className="p-3.5 rounded-xl border border-border-subtle bg-surface-2/30 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold font-mono text-text-primary">
                                Table #{idx + 1} ({tbl.rowCount} rows × {tbl.colCount} cols)
                              </span>
                              {tplTbl ? (
                                <span className="text-[11px] font-mono text-text-muted">
                                  Baseline: {tplTbl.rowCount} rows × {tplTbl.colCount} cols
                                </span>
                              ) : (
                                <span className="text-[11px] font-mono text-rose-400">Extra Table in Actual</span>
                              )}
                            </div>

                            <div className="overflow-x-auto border border-border-subtle rounded-lg">
                              <table className="w-full text-xs font-mono text-left">
                                <tbody className="divide-y divide-border-subtle">
                                  {tbl.rows.map((row: string[], rIdx: number) => (
                                    <tr key={rIdx} className={rIdx === 0 ? 'bg-surface-3 font-semibold text-text-primary' : 'hover:bg-surface-2/50'}>
                                      <td className="p-2 border-r border-border-subtle text-text-muted text-[10px] w-8 text-center select-none">
                                        {rIdx + 1}
                                      </td>
                                      {row.map((cell: string, cIdx: number) => (
                                        <td key={cIdx} className="p-2 border-r border-border-subtle text-text-secondary">
                                          {cell || <span className="text-text-muted italic">(empty)</span>}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-text-muted font-mono border border-border-subtle rounded-xl bg-surface-2/30">
                      No embedded tables found in these Word documents.
                    </div>
                  )}
                </div>
              )}

              {/* View 3: Differences Ledger */}
              {wordActiveTab === 'differences' && (
                <div className="space-y-2">
                  {wordComparisonResult.differences && wordComparisonResult.differences.length > 0 ? (
                    <div className="overflow-x-auto border border-border-subtle rounded-xl">
                      <table className="w-full text-xs font-mono text-left">
                        <thead className="bg-surface-2 text-text-primary text-[11px]">
                          <tr>
                            <th className="p-2.5 border-b border-border-subtle">Method</th>
                            <th className="p-2.5 border-b border-border-subtle">Severity</th>
                            <th className="p-2.5 border-b border-border-subtle">Category</th>
                            <th className="p-2.5 border-b border-border-subtle">Location</th>
                            <th className="p-2.5 border-b border-border-subtle">Description</th>
                            <th className="p-2.5 border-b border-border-subtle">Expected</th>
                            <th className="p-2.5 border-b border-border-subtle">Actual</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {wordComparisonResult.differences.map((diff: any, idx: number) => (
                            <tr key={idx} className="hover:bg-surface-2/40">
                              <td className="p-2.5 uppercase font-bold text-accent">{diff.method}</td>
                              <td className="p-2.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    diff.severity === 'CRITICAL'
                                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                  }`}
                                >
                                  {diff.severity}
                                </span>
                              </td>
                              <td className="p-2.5 text-text-secondary">{diff.category}</td>
                              <td className="p-2.5 text-text-muted">{diff.location || '-'}</td>
                              <td className="p-2.5 text-text-primary">{diff.description}</td>
                              <td className="p-2.5 text-emerald-400">{diff.expected !== undefined ? String(diff.expected) : '-'}</td>
                              <td className="p-2.5 text-rose-400">{diff.actual !== undefined ? String(diff.actual) : '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-emerald-400 font-mono border border-border-subtle rounded-xl bg-surface-2/30">
                      ✓ No discrepancies detected across all active comparison methods!
                    </div>
                  )}
                </div>
              )}

              {/* View 4: Properties & Metadata */}
              {wordActiveTab === 'metadata' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                  <div className="p-3.5 rounded-xl border border-border-subtle bg-surface-2/40 space-y-2">
                    <span className="font-semibold text-text-primary block">Actual Document Properties</span>
                    <div className="divide-y divide-border-subtle text-[11px]">
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Name:</span>
                        <span className="text-text-primary">{wordComparisonResult.actualDocument.fileName}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Format:</span>
                        <span className="text-accent uppercase font-bold">{wordComparisonResult.actualDocument.format}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Size:</span>
                        <span className="text-text-primary">{(wordComparisonResult.actualDocument.fileSizeBytes / 1024).toFixed(1)} KB</span>
                      </div>
                      {wordComparisonResult.actualDocument.metadata &&
                        Object.entries(wordComparisonResult.actualDocument.metadata).map(([k, v]: [string, any]) => (
                          <div key={k} className="py-1.5 flex justify-between">
                            <span className="text-text-muted capitalize">{k}:</span>
                            <span className="text-text-primary">{String(v || '(empty)')}</span>
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl border border-border-subtle bg-surface-2/40 space-y-2">
                    <span className="font-semibold text-text-primary block">Baseline Template Properties</span>
                    <div className="divide-y divide-border-subtle text-[11px]">
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Name:</span>
                        <span className="text-text-primary">{wordComparisonResult.templateDocument.fileName}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">Format:</span>
                        <span className="text-accent uppercase font-bold">{wordComparisonResult.templateDocument.format}</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span className="text-text-muted">File Size:</span>
                        <span className="text-text-primary">{(wordComparisonResult.templateDocument.fileSizeBytes / 1024).toFixed(1)} KB</span>
                      </div>
                      {wordComparisonResult.templateDocument.metadata &&
                        Object.entries(wordComparisonResult.templateDocument.metadata).map(([k, v]: [string, any]) => (
                          <div key={k} className="py-1.5 flex justify-between">
                            <span className="text-text-muted capitalize">{k}:</span>
                            <span className="text-text-primary">{String(v || '(empty)')}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Playwright Automation Snippet Generator for Word */}
          <div className="panel p-4 bg-surface-1 border border-border-subtle rounded-xl space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-accent" />
                <h3 className="text-xs font-semibold text-text-primary font-mono">
                  Playwright Word / DOCX Automation Integration
                </h3>
              </div>
              <button
                onClick={handleCopyWordSnippet}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 hover:bg-surface-3 text-text-secondary hover:text-text-primary border border-border-subtle text-[11px] font-mono transition cursor-pointer"
              >
                {copiedWordSnippet ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-accent" />
                )}
                <span>{copiedWordSnippet ? 'Copied' : 'Copy Test Code'}</span>
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Use the unified <code className="text-accent font-mono font-semibold">utilities/wordCompare.js</code>{' '}
              directly in your automated Playwright test specs to download, validate contract text, table cells, paragraph counts, and core metadata against baseline templates:
            </p>

            <pre className="p-3.5 rounded-lg bg-canvas text-text-primary font-mono text-[11px] overflow-x-auto border border-border-subtle leading-relaxed">
              {wordAutomationSnippet}
            </pre>
          </div>
        </div>
      ) : (
        /* Fallback */
        <div className="panel p-12 text-center border border-border-subtle rounded-xl bg-surface-1 flex flex-col items-center justify-center space-y-3 flex-1 min-h-[300px]">
          <div className="w-12 h-12 rounded-full bg-surface-2 flex items-center justify-center text-text-muted">
            <GitCompare className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-semibold text-text-primary capitalize">
            {activeTool} Comparison Studio
          </h2>
          <p className="text-xs text-text-muted max-w-md">
            Please select one of the comparison studios above.
          </p>
        </div>
      )}
    </div>
  );
};
