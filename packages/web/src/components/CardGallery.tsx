import {
  Download,
  Check,
  Loader2,
  Maximize2,
  Images,
  FileCode2,
  FileJson,
} from 'lucide-react';
import type { CardAspect, CardTheme, SlideType, WrappedReportData } from '@vibe-wrapped/shared';
import type { SlideDefinition } from '../lib/slides';
import { CardStage } from './CardStage';

export interface BatchExportProgress {
  current: number;
  total: number;
}

interface CardGalleryProps {
  data: WrappedReportData;
  slides: SlideDefinition[];
  aspect: CardAspect;
  theme: CardTheme;
  privacyMask: boolean;
  exportingSlide: SlideType | null;
  exportedSlide: SlideType | null;
  batchProgress: BatchExportProgress | null;
  onExportSlide: (slideType: SlideType) => void;
  onBatchExportAll: () => void;
  onExportSvgPoster: () => void;
  onExportJson: () => void;
  onOpenInStory: (index: number) => void;
}

export function CardGallery({
  data,
  slides,
  aspect,
  theme,
  privacyMask,
  exportingSlide,
  exportedSlide,
  batchProgress,
  onExportSlide,
  onBatchExportAll,
  onExportSvgPoster,
  onExportJson,
  onOpenInStory,
}: CardGalleryProps) {
  const isBatchExporting = batchProgress !== null;
  const isBusy = isBatchExporting || exportingSlide !== null;

  const gridClass =
    aspect === '9:16'
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
      : aspect === '1:1'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
        : 'grid-cols-1 lg:grid-cols-2 gap-6';

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 pb-12">
      {/* Compact Export Action Bar (export actions only) */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-900/55 border border-white/8 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="font-mono-tech text-zinc-200 font-semibold">{data.meta.year}</span>
          <span className="text-zinc-600">·</span>
          <span>共 {slides.length} 张可分享卡片</span>
          <span className="hidden sm:inline text-zinc-600">·</span>
          <span className="hidden sm:inline font-mono-tech text-[11px] text-zinc-500">
            2× PNG / SVG / JSON
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy || slides.length === 0}
            onClick={onBatchExportAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {isBatchExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Images className="w-3.5 h-3.5" />
            )}
            <span className="tabular-nums">
              {isBatchExporting
                ? `导出中 ${batchProgress.current} / ${batchProgress.total}...`
                : `批量导出全部 ${slides.length} 张 PNG`}
            </span>
          </button>

          <button
            type="button"
            onClick={onExportSvgPoster}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/8 hover:bg-white/14 text-zinc-100 border border-white/12 transition-colors cursor-pointer"
          >
            <FileCode2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>导出矢量 SVG 海报</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-white/4 hover:bg-white/10 text-zinc-300 hover:text-zinc-100 border border-white/10 transition-colors cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-zinc-400" />
            <span>导出 JSON</span>
          </button>
        </div>
      </div>

      {/* Responsive Standalone Shareable Cards Grid */}
      <div className={`grid ${gridClass}`}>
        {slides.map((slide, idx) => {
          const CardComponent = slide.Component;
          const isExporting = exportingSlide === slide.type;
          const isExported = !isBatchExporting && exportedSlide === slide.type;

          return (
            <div
              key={slide.type}
              className="group flex flex-col rounded-2xl bg-zinc-900/50 border border-white/8 p-3 transition-colors hover:border-white/18"
            >
              {/* Card Preview Frame */}
              <div className="rounded-xl overflow-hidden ring-1 ring-white/10 shadow-xl">
                <CardStage aspect={aspect} fit="width">
                  <CardComponent
                    data={data}
                    mode="export"
                    aspect={aspect}
                    theme={theme}
                    privacyMask={privacyMask}
                  />
                </CardStage>
              </div>

              {/* Card Action Bar */}
              <div className="mt-3 flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-tech text-[11px] text-zinc-500 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-xs font-medium text-zinc-200 truncate">{slide.title}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenInStory(idx)}
                    title="在故事模式中查看"
                    className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-400 hover:text-zinc-100 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onExportSlide(slide.type)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isExported
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-white/10 hover:bg-emerald-500 hover:text-zinc-950 text-zinc-100 border border-white/10 hover:border-emerald-400'
                    }`}
                  >
                    {isExporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isExported ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{isExporting ? '导出中' : isExported ? '已保存' : '下载 PNG'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
