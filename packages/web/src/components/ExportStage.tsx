import { useEffect, useRef } from 'react';
import { domToPng } from 'modern-screenshot';
import type { CardAspect, CardTheme, SlideType, WrappedReportData } from '@vibe-wrapped/shared';
import { SLIDE_REGISTRY } from '../lib/slides';
import { ARTBOARD_DIMENSIONS } from '../lib/types';
import { CARD_THEMES } from '../lib/themes';

export interface ExportJob {
  id: number;
  slideType: SlideType;
  aspect: CardAspect;
  theme: CardTheme;
  privacyMask: boolean;
}

interface ExportStageProps {
  data: WrappedReportData;
  job: ExportJob | null;
  onSuccess: (slideType: SlideType) => void;
  onError: (slideType: SlideType, message: string) => void;
}

export function ExportStage({ data, job, onSuccess, onError }: ExportStageProps) {
  const captureRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!job) return;
    let cancelled = false;

    const runExport = async () => {
      try {
        if (document.fonts?.ready) {
          await document.fonts.ready;
        }
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });

        const node = captureRef.current;
        if (!node || cancelled) return;

        const bg =
          job.slideType === 'late_night'
            ? job.theme === 'terminal'
              ? '#020806'
              : '#050713'
            : CARD_THEMES[job.theme].exportBg;

        const dataUrl = await domToPng(node, {
          scale: 2,
          backgroundColor: bg,
        });

        if (cancelled) return;

        const def = SLIDE_REGISTRY[job.slideType];
        const aspectTag = job.aspect.replace(':', 'x');
        const filename = `vibe-wrapped-${data.meta.year}-${def.slug}-${aspectTag}-${job.theme}.png`;

        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();

        onSuccess(job.slideType);
      } catch (err) {
        if (!cancelled) {
          onError(
            job.slideType,
            err instanceof Error ? err.message : '导出图片失败，请重试'
          );
        }
      }
    };

    void runExport();
    return () => {
      cancelled = true;
    };
  }, [job, data.meta.year, onSuccess, onError]);

  if (!job) return null;

  const def = SLIDE_REGISTRY[job.slideType];
  const CardComponent = def.Component;
  const dims = ARTBOARD_DIMENSIONS[job.aspect];

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-99999px',
        top: 0,
        width: dims.width,
        height: dims.height,
        pointerEvents: 'none',
        zIndex: -1,
      }}
    >
      <div
        ref={captureRef}
        style={{
          width: dims.width,
          height: dims.height,
          overflow: 'hidden',
        }}
      >
        <CardComponent
          data={data}
          mode="export"
          aspect={job.aspect}
          theme={job.theme}
          privacyMask={job.privacyMask}
        />
      </div>
    </div>
  );
}
