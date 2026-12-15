import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Download,
  Upload,
  FileJson,
  Layers,
  LayoutGrid,
  ScrollText,
  Shield,
  ShieldOff,
  Check,
  Loader2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import {
  WrappedReportDataSchema,
  createDemoWrappedReport,
  renderSummaryPosterSvg,
  type CardAspect,
  type CardTheme,
  type SlideType,
  type WrappedReportData,
} from '@vibe-wrapped/shared';
import { resolveSlides } from './lib/slides';
import { CARD_THEMES, THEME_ORDER } from './lib/themes';
import { StoryDeck } from './components/StoryDeck';
import { CardGallery, type BatchExportProgress } from './components/CardGallery';
import { LongLandingView } from './components/LongLandingView';
import { ExportStage, type ExportJob } from './components/ExportStage';

declare global {
  interface Window {
    __VIBE_WRAPPED_DATA__?: unknown;
  }
}

type ViewMode = 'story' | 'gallery' | 'landing';
type DataSourceStatus = 'loading' | 'offline' | 'imported' | 'real' | 'demo';

interface ToastState {
  message: string;
  variant: 'info' | 'error';
}

interface ActiveBatchState {
  queue: SlideType[];
  index: number;
  total: number;
  succeeded: number;
  failed: number;
  aspect: CardAspect;
  theme: CardTheme;
  privacyMask: boolean;
}

function readPreInjectedData(): WrappedReportData | null {
  if (typeof window === 'undefined' || window.__VIBE_WRAPPED_DATA__ === undefined) {
    return null;
  }
  const parsed = WrappedReportDataSchema.safeParse(window.__VIBE_WRAPPED_DATA__);
  return parsed.success ? parsed.data : null;
}

function triggerBlobDownload(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const initialOfflineData = useMemo(() => readPreInjectedData(), []);

  const [data, setData] = useState<WrappedReportData>(
    () => initialOfflineData ?? createDemoWrappedReport(2026)
  );
  const [dataStatus, setDataStatus] = useState<DataSourceStatus>(() =>
    initialOfflineData ? (initialOfflineData.meta.isDemo ? 'demo' : 'offline') : 'loading'
  );
  const [viewMode, setViewMode] = useState<ViewMode>('story');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [theme, setTheme] = useState<CardTheme>('midnight');
  const [aspect, setAspect] = useState<CardAspect>('9:16');
  const [privacyMask, setPrivacyMask] = useState(() =>
    Boolean(initialOfflineData?.meta.privacyMaskedByDefault)
  );

  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [exportedSlide, setExportedSlide] = useState<SlideType | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchExportProgress | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const jobCounterRef = useRef(0);
  const batchRef = useRef<ActiveBatchState | null>(null);
  const batchTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  // Load /wrapped-data.json only when pre-injected offline data is not present
  useEffect(() => {
    if (initialOfflineData) {
      return;
    }

    let active = true;
    const loadReport = async () => {
      try {
        const res = await fetch('/wrapped-data.json', { cache: 'no-store' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json: unknown = await res.json();
        const parsed = WrappedReportDataSchema.safeParse(json);
        if (!parsed.success) {
          throw new Error('Schema validation failed');
        }
        if (!active) return;
        setData(parsed.data);
        setPrivacyMask(Boolean(parsed.data.meta.privacyMaskedByDefault));
        setDataStatus(parsed.data.meta.isDemo ? 'demo' : 'real');
      } catch {
        if (!active) return;
        const fallback = createDemoWrappedReport(2026);
        setData(fallback);
        setPrivacyMask(Boolean(fallback.meta.privacyMaskedByDefault));
        setDataStatus('demo');
      }
    };

    void loadReport();
    return () => {
      active = false;
    };
  }, [initialOfflineData]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (batchTimerRef.current !== null) {
        window.clearTimeout(batchTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const slides = useMemo(() => resolveSlides(data), [data]);
  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeSlideIndex] ?? slides[0];

  const showToast = useCallback((message: string, variant: 'info' | 'error' = 'info') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, variant });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
      toastTimerRef.current = null;
    }, variant === 'error' ? 3200 : 2600);
  }, []);

  const importReportFile = useCallback(
    async (file: File) => {
      if (batchRef.current !== null || exportJob !== null) {
        showToast('正在导出卡片，请稍后再导入报告', 'error');
        return;
      }

      try {
        const text = await file.text();
        let raw: unknown;
        try {
          raw = JSON.parse(text);
        } catch {
          showToast('无效的 JSON 文件，请检查文件内容', 'error');
          return;
        }

        const parsed = WrappedReportDataSchema.safeParse(raw);
        if (!parsed.success) {
          showToast('JSON 格式不匹配，请选择有效的 Vibe Wrapped 报告文件', 'error');
          return;
        }

        setData(parsed.data);
        setPrivacyMask(Boolean(parsed.data.meta.privacyMaskedByDefault));
        setDataStatus(parsed.data.meta.isDemo ? 'demo' : 'imported');
        setActiveSlideIndex(0);
        showToast(`已载入 ${parsed.data.meta.year} 年度报告`);
      } catch {
        showToast('读取 JSON 文件失败，请重试', 'error');
      }
    },
    [exportJob, showToast]
  );

  const handleFileInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) {
        void importReportFile(file);
      }
    },
    [importReportFile]
  );

  // Viewport drag-and-drop JSON file loader
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void importReportFile(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importReportFile]);

  const advanceBatchQueue = useCallback(
    (didSucceed: boolean) => {
      const batch = batchRef.current;
      if (!batch) return;

      if (didSucceed) {
        batch.succeeded += 1;
      } else {
        batch.failed += 1;
      }

      const nextIndex = batch.index + 1;
      if (nextIndex < batch.total) {
        setExportJob(null);
        batchTimerRef.current = window.setTimeout(() => {
          batchTimerRef.current = null;
          const activeBatch = batchRef.current;
          if (!activeBatch) return;
          activeBatch.index = nextIndex;
          setBatchProgress({ current: nextIndex + 1, total: activeBatch.total });
          jobCounterRef.current += 1;
          setExportJob({
            id: jobCounterRef.current,
            slideType: activeBatch.queue[nextIndex],
            aspect: activeBatch.aspect,
            theme: activeBatch.theme,
            privacyMask: activeBatch.privacyMask,
          });
        }, 180);
        return;
      }

      const { total, succeeded, failed } = batch;
      batchRef.current = null;
      setBatchProgress(null);
      setExportJob(null);
      if (failed === 0) {
        showToast(`已批量导出全部 ${total} 张高清 2× PNG 卡片`);
      } else {
        showToast(`批量导出完成：成功 ${succeeded} 张，失败 ${failed} 张`, 'error');
      }
    },
    [showToast]
  );

  const triggerExport = useCallback(
    (slideType: SlideType, targetAspect: CardAspect) => {
      if (batchRef.current !== null || exportJob !== null) return;
      jobCounterRef.current += 1;
      setExportJob({
        id: jobCounterRef.current,
        slideType,
        aspect: targetAspect,
        theme,
        privacyMask,
      });
    },
    [exportJob, theme, privacyMask]
  );

  const handleBatchExportAll = useCallback(() => {
    if (batchRef.current !== null || exportJob !== null || slides.length === 0) {
      return;
    }

    const queue = slides.map((slide) => slide.type);
    const nextBatch: ActiveBatchState = {
      queue,
      index: 0,
      total: queue.length,
      succeeded: 0,
      failed: 0,
      aspect,
      theme,
      privacyMask,
    };

    batchRef.current = nextBatch;
    setBatchProgress({ current: 1, total: queue.length });
    jobCounterRef.current += 1;
    setExportJob({
      id: jobCounterRef.current,
      slideType: queue[0],
      aspect,
      theme,
      privacyMask,
    });
  }, [exportJob, slides, aspect, theme, privacyMask]);

  const handleExportSvgPoster = useCallback(() => {
    try {
      const svg = renderSummaryPosterSvg(data, {
        theme,
        privacyMask,
        aspect: aspect === '16:9' ? '16:9' : '9:16',
      });
      const filename = `vibe-wrapped-${data.meta.year}-poster-${theme}.svg`;
      triggerBlobDownload(svg, 'image/svg+xml;charset=utf-8', filename);
      showToast('已导出矢量 SVG 总结海报');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出 SVG 海报失败，请重试', 'error');
    }
  }, [data, theme, privacyMask, aspect, showToast]);

  const handleExportLongSvg = useCallback(() => {
    try {
      const svg = renderSummaryPosterSvg(data, {
        theme,
        privacyMask,
        aspect: 'long',
      });
      const filename = `vibe-wrapped-${data.meta.year}-landing-${theme}.svg`;
      triggerBlobDownload(svg, 'image/svg+xml;charset=utf-8', filename);
      showToast('已导出矢量年度长图 SVG');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '导出矢量长图失败，请重试', 'error');
    }
  }, [data, theme, privacyMask, showToast]);

  const handleExportJson = useCallback(() => {
    const filename = `wrapped-${data.meta.year}.json`;
    triggerBlobDownload(
      JSON.stringify(data, null, 2),
      'application/json;charset=utf-8',
      filename
    );
    showToast(`已导出 ${filename}`);
  }, [data, showToast]);

  const handleExportSuccess = useCallback(
    (slideType: SlideType) => {
      if (batchRef.current !== null) {
        advanceBatchQueue(true);
        return;
      }

      setExportJob(null);
      setExportedSlide(slideType);
      showToast('已导出高清 2× PNG 卡片');
      window.setTimeout(() => {
        setExportedSlide((prev) => (prev === slideType ? null : prev));
      }, 2200);
    },
    [advanceBatchQueue, showToast]
  );

  const handleExportError = useCallback(
    (_slideType: SlideType, message: string) => {
      if (batchRef.current !== null) {
        advanceBatchQueue(false);
        return;
      }

      setExportJob(null);
      showToast(message, 'error');
    },
    [advanceBatchQueue, showToast]
  );

  const handleOpenInStory = useCallback((index: number) => {
    setActiveSlideIndex(index);
    setViewMode('story');
  }, []);

  const isBusyExporting = exportJob !== null || batchProgress !== null;
  const isExportingCurrent = !batchProgress && exportJob?.slideType === currentSlide.type;
  const isExportedCurrent = !batchProgress && exportedSlide === currentSlide.type;

  const statusBadge = useMemo(() => {
    switch (dataStatus) {
      case 'offline':
        return {
          label: '离线档案',
          pillClass: 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300',
          dotClass: 'bg-emerald-400',
        };
      case 'imported':
        return {
          label: `已导入 · ${data.meta.year}`,
          pillClass: 'bg-sky-500/10 border-sky-400/30 text-sky-300',
          dotClass: 'bg-sky-400',
        };
      case 'real':
        return {
          label: '本机真实数据',
          pillClass: 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300',
          dotClass: 'bg-emerald-400',
        };
      case 'demo':
      default:
        return {
          label: '演示数据 · 运行 pnpm wrapped 生成真实报告',
          pillClass: 'bg-amber-500/10 border-amber-400/25 text-amber-200/90',
          dotClass: 'bg-amber-400',
        };
    }
  }, [dataStatus, data.meta.year]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`min-h-[100dvh] flex flex-col bg-[#070810] text-zinc-100 ${
          viewMode === 'story' ? 'h-[100dvh] overflow-hidden' : ''
        }`}
      >
        {/* Hidden JSON File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={handleFileInputChange}
        />

        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 shrink-0 h-14 px-3 sm:px-5 border-b border-white/8 bg-[#070810]/85 backdrop-blur-xl flex items-center justify-between gap-2">
          {/* Left: Brand & Data Source Status Pill */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="font-display font-extrabold text-[13px] sm:text-sm tracking-[0.06em] text-zinc-100">
                VIBE WRAPPED
              </span>
            </div>

            {dataStatus !== 'loading' && (
              <div className="hidden md:inline-flex items-center gap-1.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border truncate ${statusBadge.pillClass}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusBadge.dotClass}`} />
                  {statusBadge.label}
                </span>
                {data.meta.llmEnriched && !data.meta.isDemo && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium border bg-sky-500/10 border-sky-400/30 text-sky-300 shrink-0">
                    <Sparkles className="w-2.5 h-2.5" />
                    LLM 叙事
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Center: Mode Segmented Switch */}
          <div className="inline-flex items-center p-0.5 rounded-xl bg-white/6 border border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('story')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'story'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>故事模式</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'gallery'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>卡片墙</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('landing')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'landing'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>年度长图</span>
            </button>
          </div>

          {/* Right: Import JSON, Theme Swatches, Privacy Mask, Context Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Import JSON Button */}
            <button
              type="button"
              disabled={isBusyExporting}
              onClick={() => fileInputRef.current?.click()}
              title="导入任意年份 wrapped-YYYY.json（也可直接拖放到页面）"
              aria-label="导入 JSON 报告"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-medium border bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10 hover:text-zinc-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">导入 JSON</span>
            </button>

            {/* Theme Swatches */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/5 border border-white/10"
              role="group"
              aria-label="切换主题"
            >
              {THEME_ORDER.map((tId) => {
                const tk = CARD_THEMES[tId];
                const active = theme === tId;
                return (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => setTheme(tId)}
                    title={tk.label}
                    aria-label={tk.label}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                      active
                        ? 'scale-110 ring-2 ring-white ring-offset-1 ring-offset-[#070810]'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ background: tk.swatch }}
                  />
                );
              })}
            </div>

            {/* Privacy Mask Toggle */}
            <button
              type="button"
              onClick={() => setPrivacyMask((v) => !v)}
              title={privacyMask ? '已开启隐私打码（点击关闭）' : '点击开启项目名隐私打码'}
              aria-label="隐私打码开关"
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                privacyMask
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {privacyMask ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
              <span className="hidden lg:inline">打码</span>
            </button>

            {/* Story Mode Export Current Card PNG / Gallery Mode Aspect Switcher */}
            {viewMode === 'story' ? (
              <button
                type="button"
                disabled={isBusyExporting}
                onClick={() => triggerExport(currentSlide.type, '9:16')}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExportingCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isExportedCurrent ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isExportingCurrent ? '导出中' : isExportedCurrent ? '已导出' : '导出 PNG'}
                </span>
              </button>
            ) : viewMode === 'gallery' ? (
              <div
                className="hidden sm:inline-flex items-center p-0.5 rounded-xl bg-white/5 border border-white/10"
                role="group"
                aria-label="切换卡片画幅"
              >
                {(['9:16', '1:1', '16:9'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspect(ratio)}
                    className={`px-2 py-1 rounded-lg font-mono-tech text-[11px] font-medium transition-colors cursor-pointer ${
                      aspect === ratio
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </header>

        {/* Compact Mobile Data Status Strip (only visible on < md) */}
        {dataStatus === 'demo' && (
          <div className="md:hidden shrink-0 px-3 py-1 bg-amber-500/8 border-b border-amber-500/15 text-center text-[10.5px] text-amber-200/85">
            演示数据 · 运行 <code className="font-mono-tech">pnpm wrapped</code> 生成真实报告
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 flex flex-col min-h-0">
          {viewMode === 'story' ? (
            <StoryDeck
              data={data}
              slides={slides}
              activeIndex={safeSlideIndex}
              onChangeIndex={setActiveSlideIndex}
              theme={theme}
              privacyMask={privacyMask}
            />
          ) : viewMode === 'gallery' ? (
            <CardGallery
              data={data}
              slides={slides}
              aspect={aspect}
              theme={theme}
              privacyMask={privacyMask}
              exportingSlide={exportJob?.slideType ?? null}
              exportedSlide={exportedSlide}
              batchProgress={batchProgress}
              onExportSlide={(slideType) => triggerExport(slideType, aspect)}
              onBatchExportAll={handleBatchExportAll}
              onExportSvgPoster={handleExportSvgPoster}
              onExportJson={handleExportJson}
              onOpenInStory={handleOpenInStory}
            />
          ) : (
            <LongLandingView
              data={data}
              theme={theme}
              privacyMask={privacyMask}
              onExportLongSvg={handleExportLongSvg}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Offscreen Unscaled Export Renderer */}
        <ExportStage
          data={data}
          job={exportJob}
          onSuccess={handleExportSuccess}
          onError={handleExportError}
        />

        {/* Drag-and-Drop JSON Overlay */}
        {isDraggingFile && (
          <div
            aria-hidden="true"
            className="fixed inset-0 z-50 pointer-events-none bg-[#070810]/80 backdrop-blur-md flex items-center justify-center p-6"
          >
            <div className="max-w-md w-full rounded-3xl border-2 border-dashed border-emerald-400/60 bg-zinc-900/90 px-8 py-9 text-center shadow-2xl">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400 mb-4">
                <FileJson className="w-6 h-6" />
              </div>
              <div className="text-base font-semibold text-zinc-100">
                松手导入 Vibe Wrapped JSON 报告
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">
                支持任意年份 <span className="font-mono-tech text-zinc-300">wrapped-YYYY.json</span>，即时切换预览与对比
              </p>
            </div>
          </div>
        )}

        {/* Subtle Export / Validation Toast */}
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium shadow-2xl backdrop-blur-md border ${
              toast.variant === 'error'
                ? 'bg-rose-950/95 border-rose-400/40 text-rose-100'
                : 'bg-zinc-900/95 border-white/15 text-zinc-100'
            }`}
          >
            {toast.variant === 'error' && <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    </MotionConfig>
  );
}

export default App;
