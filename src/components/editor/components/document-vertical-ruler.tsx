import type { PointerEvent } from 'react';
import type { Editor } from '@tiptap/react';
import type { DocumentVerticalMargins } from 'src/lib/document-paper';

import { createPortal } from 'react-dom';
import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Slider from '@mui/material/Slider';

import {
  DOCUMENT_HEADER_DEFAULT_TOP_CM,
  MAX_DOCUMENT_VERTICAL_MARGIN_CM,
} from 'src/lib/document-paper';

import { useDocumentPageLayout } from './use-document-page-layout';

export function DocumentVerticalRuler({
  editor,
  zoom,
  unit,
  activeHeaderPage,
  activeFooterPage = null,
  footerBottomMarginCm,
  onFooterMarginChange,
  headerTopMarginCm = DOCUMENT_HEADER_DEFAULT_TOP_CM,
  onHeaderMarginChange,
  margins,
  onMarginsChange,
}: {
  editor: Editor;
  zoom: number;
  unit: 'cm' | 'in';
  activeHeaderPage: number | null;
  activeFooterPage?: number | null;
  footerBottomMarginCm?: number;
  onFooterMarginChange?: (cm: number) => void;
  headerTopMarginCm?: number;
  onHeaderMarginChange?: (cm: number) => void;
  margins: DocumentVerticalMargins;
  onMarginsChange?: (margins: DocumentVerticalMargins) => void;
}) {
  const layout = useDocumentPageLayout(editor, zoom);
  const container = layout?.container;
  const [guide, setGuide] = useState<{ page: number; offset: number } | null>(null);
  const ruler = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ruler.current;
    if (!container || !element) return undefined;

    const syncHorizontalOffset = () => {
      element.style.left = `${container.scrollLeft}px`;
    };
    syncHorizontalOffset();
    container.addEventListener('scroll', syncHorizontalOffset, { passive: true });
    return () => container.removeEventListener('scroll', syncHorizontalOffset);
  }, [container]);

  if (!layout) return null;

  const { scale } = layout;
  const step = (unit === 'cm' ? 96 / 2.54 : 96) * scale;
  const division = step / 5;
  const labelInset = 9;
  const labelInterval = Math.max(1, Math.ceil(17 / step));

  function showGuide(event: PointerEvent<HTMLDivElement>, page: number, height: number) {
    const { top } = event.currentTarget.getBoundingClientRect();
    setGuide({ page, offset: Math.max(0, Math.min(height, event.clientY - top)) });
  }

  return createPortal(
    <>
      <Box
        ref={ruler}
        sx={{ position: 'absolute', top: 0, left: 0, zIndex: 4, pointerEvents: 'none' }}
      >
        {layout.pages.map((rect, index) => {
          const height = rect.height * scale;
          const pageHeightCm = (rect.height * 2.54) / 96;
          const padding = index === 0 ? layout.topPadding : layout.repeatedTopPadding;
          const editingHeader = activeHeaderPage === index + 1;
          const editingFooter = activeFooterPage === index + 1;
          const showMarginHandle =
            activeFooterPage !== null
              ? editingFooter && onFooterMarginChange
              : activeHeaderPage === null
                ? onMarginsChange
                : editingHeader && onHeaderMarginChange;
          const regionMarginLabel = editingFooter
            ? 'ระยะขอบส่วนท้าย'
            : editingHeader
              ? 'ระยะขอบส่วนหัว'
              : undefined;
          const origin = editingHeader ? 0 : padding * scale;
          const first = Math.ceil(-origin / step);
          const last = Math.floor((height - origin) / step);
          return (
            <Box
              key={index}
              data-document-vertical-ruler={index + 1}
              onPointerDown={(event) => {
                if (event.button !== 0 || (event.target as Element).closest('.MuiSlider-thumb'))
                  return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                showGuide(event, index, height);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) showGuide(event, index, height);
              }}
              onLostPointerCapture={() => setGuide(null)}
              sx={{
                cursor: 'row-resize',
                touchAction: 'none',
                pointerEvents: 'auto',
                position: 'absolute',
                top: layout.top + rect.top * scale,
                left: 0,
                width: 34,
                boxSizing: 'border-box',
                height,
                overflow: 'hidden',
                borderRight: 1,
                borderColor: 'divider',
                bgcolor: 'common.white',
                backgroundImage: (theme) =>
                  `linear-gradient(to bottom, ${theme.vars.palette.divider} 1px, transparent 1px)`,
                backgroundSize: `5px ${division}px`,
                backgroundPosition: `right ${origin % division}px`,
                backgroundRepeat: 'repeat-y',
              }}
            >
              {showMarginHandle && (
                <Slider
                  orientation="vertical"
                  track={false}
                  disableSwap
                  min={0}
                  max={pageHeightCm}
                  step={0.01}
                  value={
                    editingHeader
                      ? pageHeightCm - headerTopMarginCm
                      : editingFooter
                        ? (footerBottomMarginCm ?? margins.bottom)
                        : [margins.bottom, pageHeightCm - margins.top]
                  }
                  slotProps={{ thumb: { title: regionMarginLabel } }}
                  getAriaLabel={(thumb) =>
                    regionMarginLabel ?? (thumb === 0 ? 'ขอบกระดาษล่าง' : 'ขอบกระดาษบน')
                  }
                  getAriaValueText={(value, thumb) => {
                    const cm = editingHeader || thumb !== 0 ? pageHeightCm - value : value;
                    return unit === 'cm'
                      ? `${cm.toFixed(2)} ซม.`
                      : `${(cm / 2.54).toFixed(2)} นิ้ว`;
                  }}
                  onChange={(_event, values, thumb) => {
                    const distance =
                      typeof values === 'number'
                        ? editingFooter
                          ? values
                          : pageHeightCm - values
                        : thumb === 0
                          ? values[0]
                          : pageHeightCm - values[1];
                    const next = Math.min(
                      MAX_DOCUMENT_VERTICAL_MARGIN_CM,
                      Math.max(0, Math.round(distance * 100) / 100)
                    );
                    if (editingHeader) onHeaderMarginChange?.(next);
                    else if (editingFooter) onFooterMarginChange?.(next);
                    else onMarginsChange?.({ ...margins, [thumb === 0 ? 'bottom' : 'top']: next });
                  }}
                  sx={{
                    position: 'absolute',
                    insetBlock: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                    zIndex: 2,
                    '&.MuiSlider-root': { p: 0 },
                    '& .MuiSlider-rail': { display: 'none' },
                    '& .MuiSlider-thumb': {
                      width: '100%',
                      height: 16,
                      pointerEvents: 'auto',
                      cursor: 'ns-resize',
                      bgcolor: 'transparent',
                      color: 'primary.main',
                      boxShadow: 'none',
                      borderRadius: 0,
                      '&:hover, &.Mui-active, &.Mui-focusVisible': {
                        color: 'primary.dark',
                        boxShadow: 'none',
                      },
                      '&::before': { display: 'none' },
                      '&::after': {
                        position: 'absolute',
                        inset: '50% auto auto 0',
                        width: editingHeader ? 11 : 0,
                        height: 0,
                        transform: 'translateY(-50%)',
                        borderBlock: editingHeader ? undefined : '6px solid transparent',
                        borderTop: editingHeader ? '2px dashed currentColor' : undefined,
                        borderLeft: editingHeader ? undefined : '8px solid currentColor',
                        borderRadius: 0,
                      },
                    },
                  }}
                />
              )}
              {guide?.page === index && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: guide.offset,
                    insetInline: 0,
                    height: '1px',
                    bgcolor: 'info.main',
                    pointerEvents: 'none',
                    zIndex: 1,
                  }}
                />
              )}
              {Array.from({ length: last - first + 1 }, (_tick, tick) => {
                const value = first + tick;
                const tickTop = origin + value * step;
                const labelTop = Math.max(labelInset, Math.min(height - labelInset, tickTop));
                return (
                  <Box
                    key={value}
                    aria-hidden
                    sx={{
                      position: 'absolute',
                      right: 0,
                      top: tickTop,
                      width: 11,
                      borderTop: 1,
                      borderColor: value === 0 ? 'common.white' : 'divider',
                    }}
                  >
                    {value % labelInterval === 0 && (
                      <Box
                        component="span"
                        sx={{
                          position: 'absolute',
                          right: 13,
                          top: labelTop - tickTop,
                          transform: 'translateY(-50%) rotate(-90deg)',
                          color: 'text.secondary',
                          fontSize: 9,
                          lineHeight: 1,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {value}
                      </Box>
                    )}
                  </Box>
                );
              })}
            </Box>
          );
        })}
      </Box>
      {guide && layout.pages[guide.page] && (
        <Box
          aria-hidden
          data-document-horizontal-guide
          sx={{
            position: 'absolute',
            left: layout.left + (layout.width - layout.pages[guide.page].width * scale) / 2,
            width: layout.pages[guide.page].width * scale,
            top:
              layout.top +
              layout.pages[guide.page].top * scale +
              guide.offset,
            height: '1px',
            bgcolor: 'info.main',
            pointerEvents: 'none',
            zIndex: 4,
          }}
        />
      )}
    </>,
    layout.container
  );
}
