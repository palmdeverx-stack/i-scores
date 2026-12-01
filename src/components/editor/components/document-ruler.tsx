import type { Editor } from '@tiptap/react';
import type { Ref, PointerEvent } from 'react';
import type { DocumentHorizontalMargins } from 'src/lib/document-paper';

import { useEditorState } from '@tiptap/react';
import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Slider from '@mui/material/Slider';
import Typography from '@mui/material/Typography';

import { DOCUMENT_TAB_ATTRIBUTE } from 'src/lib/document-text-format';
import { MAX_DOCUMENT_HORIZONTAL_MARGIN_CM } from 'src/lib/document-paper';
import { MAX_DOCUMENT_LIST_GAP_CM, MAX_DOCUMENT_LIST_INDENT_CM } from 'src/lib/document-numbering';

const CSS_PIXELS_PER_CM = 96 / 2.54;

function getParagraphTextLeft(paragraph: Element) {
  const walker = paragraph.ownerDocument.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const offset = node.textContent?.search(/\S/) ?? -1;
    if (offset < 0) continue;
    const range = paragraph.ownerDocument.createRange();
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    const rect = range.getClientRects()[0];
    if (rect) return rect.left;
  }
  return paragraph.getBoundingClientRect().left;
}

export function DocumentRuler({
  ref,
  paperWidthCm,
  unit,
  zoom,
  margins,
  editor,
  editingHeader = false,
  listSpacing,
  guidePosition,
  onGuideChange,
  onChange,
  onListSpacingChange,
}: {
  ref: Ref<HTMLDivElement>;
  paperWidthCm: number;
  unit: 'cm' | 'in';
  zoom: number;
  margins: DocumentHorizontalMargins;
  editor: Editor;
  editingHeader?: boolean;
  listSpacing?: { indent: number; gap: number; position: number } | null;
  guidePosition: number | null;
  onGuideChange: (position: number | null) => void;
  onChange?: (margins: DocumentHorizontalMargins) => void;
  onListSpacingChange?: (attribute: 'listIndent' | 'listGap', value: number) => void;
}) {
  const length = unit === 'cm' ? paperWidthCm : paperWidthCm / 2.54;
  const scaleRef = useRef<HTMLDivElement>(null);
  const tabParagraph = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (editingHeader) return null;
      const { $from } = current.state.selection;
      if (!$from.depth || !$from.parent.isTextblock) return null;
      for (let index = 0; index < $from.parent.childCount; index += 1) {
        if ($from.parent.child(index).type.name === 'documentTab') {
          return { position: $from.before(), content: $from.parent.toJSON() };
        }
      }
      return null;
    },
  });
  const [tabStops, setTabStops] = useState<{ position: number; offsets: number[] } | null>(null);
  const [alignment, setAlignment] = useState<{
    number: number;
    text: number;
    percentPerCm: number;
  } | null>(null);

  useEffect(() => {
    if (!tabParagraph || editor.isDestroyed || !scaleRef.current) return undefined;
    const scale = scaleRef.current;
    const paragraph = editor.view.nodeDOM(tabParagraph.position);
    if (!(paragraph instanceof HTMLElement)) return undefined;

    const measure = () => {
      const ruler = scale.getBoundingClientRect();
      if (!ruler.width) return;
      const offsets = Array.from(paragraph.querySelectorAll(`[${DOCUMENT_TAB_ATTRIBUTE}="true"]`))
        .map((tab) => ((tab.getBoundingClientRect().right - ruler.left) / ruler.width) * 100)
        .filter((offset) => offset >= 0 && offset <= 100)
        .map((offset) => Math.round(offset * 1000) / 1000);
      const unique = [...new Set(offsets)];
      setTabStops((previous) =>
        previous?.position === tabParagraph.position &&
        previous.offsets.length === unique.length &&
        previous.offsets.every((offset, index) => offset === unique[index])
          ? previous
          : { position: tabParagraph.position, offsets: unique }
      );
    };
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(paragraph);
    observer.observe(scale);
    paragraph.ownerDocument.fonts?.addEventListener('loadingdone', measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      paragraph.ownerDocument.fonts?.removeEventListener('loadingdone', measure);
    };
  }, [editor, tabParagraph, margins.left, margins.right, zoom]);

  useEffect(() => {
    if (!listSpacing || editor.isDestroyed || !scaleRef.current) return undefined;

    const { view } = editor;
    const paper = view.dom;
    const scale = scaleRef.current;
    const position = view.state.doc.resolve(listSpacing.position);
    let item: HTMLElement | undefined;
    for (let depth = position.depth; depth > 0; depth -= 1) {
      if (position.node(depth).type.name !== 'listItem') continue;
      const element = view.nodeDOM(position.before(depth));
      if (element instanceof HTMLElement && element.parentElement?.matches('ol[data-numbering]')) {
        item = element;
        break;
      }
    }
    const paragraph = item?.querySelector(':scope > p');
    if (!item || !paragraph) return undefined;

    const measure = () => {
      const rulerRect = scale.getBoundingClientRect();
      const paperRect = paper.getBoundingClientRect();
      if (!rulerRect.width || !paper.offsetWidth) return;
      const percent = (left: number) => ((left - rulerRect.left) / rulerRect.width) * 100;
      const next = {
        number: percent(item.getBoundingClientRect().left),
        text: percent(getParagraphTextLeft(paragraph)),
        percentPerCm:
          (CSS_PIXELS_PER_CM * paperRect.width * 100) / (paper.offsetWidth * rulerRect.width),
      };
      setAlignment((previous) =>
        previous?.number === next.number &&
        previous.text === next.text &&
        previous.percentPerCm === next.percentPerCm
          ? previous
          : next
      );
    };

    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(paper);
    observer.observe(scale);
    observer.observe(item);
    observer.observe(paragraph);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [editor, listSpacing, margins.left, margins.right, zoom]);
  const formatValue = (value: number, index: number) => {
    const cm = Math.max(0, index === 0 ? value : paperWidthCm - value);
    return unit === 'cm' ? `${cm.toFixed(1)} ซม.` : `${(cm / 2.54).toFixed(2)} นิ้ว`;
  };
  function showGuide(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    onGuideChange(Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)));
  }

  return (
    <Box ref={ref} sx={{ px: 'var(--document-viewport-inline-padding, 36px)', borderBottom: 1, borderColor: 'divider', overflow: 'hidden' }}>
      <Box
        ref={scaleRef}
        onPointerDown={(event) => {
          if (event.button !== 0 || (event.target as Element).closest('.MuiSlider-thumb')) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          showGuide(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) showGuide(event);
        }}
        onLostPointerCapture={() => onGuideChange(null)}
        sx={{
          mx: 'auto',
          width: `${paperWidthCm}cm`,
          boxSizing: 'border-box',
          zoom: zoom / 100,
          display: 'flex',
          position: 'relative',
          height: 34,
          touchAction: 'none',
          cursor: 'col-resize',
        }}
      >
        {Array.from({ length: Math.floor(length * 5) + 1 }, (_, index) => {
          const major = index % 5 === 0;
          const position = (index / (length * 5)) * 100;

          return (
            <Box
              key={index}
              aria-hidden
              sx={{
                position: 'absolute',
                left: `${position}%`,
                bottom: 0,
                height: major ? 11 : 5,
                borderLeft: 1,
                borderColor: 'divider',
              }}
            >
              {major && (
                <Typography
                  variant="caption"
                  sx={{
                    position: 'absolute',
                    bottom: '100%',
                    left: 0,
                    transform: 'translateX(-50%)',
                    fontSize: 9,
                    color: 'text.secondary',
                  }}
                >
                  {index / 5}
                </Typography>
              )}
            </Box>
          );
        })}
        {!editingHeader &&
          tabParagraph &&
          tabStops?.position === tabParagraph.position &&
          tabStops.offsets.map((offset) => (
            <Box
              key={offset}
              data-document-tab-stop
              aria-hidden
              sx={{
                position: 'absolute',
                left: `${offset}%`,
                top: 16,
                transform: 'translateX(-50%)',
                width: '11px',
                height: '4px',
                bgcolor: 'primary.main',
                borderRadius: '1px',
                pointerEvents: 'none',
                zIndex: 1,
              }}
            />
          ))}
        {guidePosition !== null && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute',
              insetBlock: 0,
              left: `${guidePosition}%`,
              width: '1px',
              bgcolor: 'info.main',
              pointerEvents: 'none',
            }}
          />
        )}
        <Slider
          disableSwap
          disabled={!onChange}
          min={0}
          max={paperWidthCm}
          step={0.1}
          track={false}
          value={[margins.left, Math.round((paperWidthCm - margins.right) * 100) / 100]}
          getAriaLabel={(index) =>
            `ขอบ${editingHeader ? 'ส่วนหัว' : 'เนื้อหา'}ด้าน${index === 0 ? 'ซ้าย' : 'ขวา'}`
          }
          getAriaValueText={formatValue}
          onChange={(_, value, thumb) => {
            if (!Array.isArray(value)) return;
            const position = thumb === 0 ? value[0] : paperWidthCm - value[1];
            const next = Math.min(
              MAX_DOCUMENT_HORIZONTAL_MARGIN_CM,
              Math.max(0, Math.round(position * 100) / 100)
            );
            onChange?.({ ...margins, [thumb === 0 ? 'left' : 'right']: next });
          }}
          sx={{
            position: 'absolute',
            insetInline: 0,
            top: 0,
            height: 34,
            pointerEvents: 'none',
            '&.MuiSlider-root': { p: 0 },
            '& .MuiSlider-rail': { display: 'none' },
            '& .MuiSlider-thumb': {
              width: 16,
              height: 34,
              pointerEvents: onChange ? 'auto' : 'none',
              cursor: onChange ? 'ew-resize' : 'default',
              bgcolor: 'transparent',
              color: 'primary.main',
              border: 0,
              boxShadow: 'none',
              '&:hover, &.Mui-active, &.Mui-focusVisible': {
                color: 'primary.dark',
                boxShadow: 'none',
              },
              '&::before': {
                top: 'auto',
                bottom: 1,
                left: '50%',
                width: 0,
                height: 0,
                opacity: 1,
                borderRadius: 0,
                borderInline: '6px solid transparent',
                borderTop: '8px solid currentColor',
                backgroundImage: 'none',
                transform: 'translateX(-50%)',
                boxShadow: 'none',
              },
              '&[data-index="0"]': {
                backgroundImage: 'linear-gradient(currentColor, currentColor)',
                backgroundSize: '1px 100%',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                '&::before': { top: 0, bottom: 'auto' },
              },
              '&.Mui-focusVisible::before': { filter: 'brightness(0.75)' },
            },
          }}
        />
        {listSpacing &&
          alignment &&
          (['listIndent', 'listGap'] as const).map((attribute) => {
            const isGap = attribute === 'listGap';
            const max = isGap ? MAX_DOCUMENT_LIST_GAP_CM : MAX_DOCUMENT_LIST_INDENT_CM;
            const currentValue = isGap ? listSpacing.gap : listSpacing.indent;
            const start =
              (isGap ? alignment.text : alignment.number) - currentValue * alignment.percentPerCm;

            return (
              <Slider
                key={attribute}
                disabled={!onListSpacingChange}
                min={0}
                max={max}
                step={0.1}
                track={false}
                value={currentValue}
                aria-label={isGap ? 'ช่องว่างระหว่างเลขกับข้อความ' : 'ระยะเยื้องรายการลำดับเลข'}
                getAriaValueText={(value) => formatValue(value, 0)}
                onChange={(_, value) => {
                  if (typeof value === 'number') onListSpacingChange?.(attribute, value);
                }}
                sx={{
                  position: 'absolute',
                  left: `${start}%`,
                  width: `${max * alignment.percentPerCm}%`,
                  top: isGap ? 4 : 18,
                  height: isGap ? 10 : 5,
                  color: 'primary.main',
                  pointerEvents: 'none',
                  '&.MuiSlider-root': { p: 0 },
                  '& .MuiSlider-rail': { display: 'none' },
                  '& .MuiSlider-thumb': {
                    pointerEvents: onListSpacingChange ? 'auto' : 'none',
                    cursor: onListSpacingChange ? 'ew-resize' : 'default',
                    width: 13,
                    height: isGap ? 10 : 5,
                    borderRadius: 0,
                    border: 0,
                    bgcolor: isGap ? 'transparent' : 'currentColor',
                    color: 'inherit',
                    boxShadow: 'none',
                    '&::before': isGap
                      ? {
                          width: 0,
                          height: 0,
                          opacity: 1,
                          borderRadius: 0,
                          borderInline: '6px solid transparent',
                          borderTop: '8px solid currentColor',
                          backgroundImage: 'none',
                          boxShadow: 'none',
                        }
                      : { display: 'none' },
                    '&::after': { width: 19, height: 13 },
                    '&:hover, &.Mui-active, &.Mui-focusVisible': {
                      color: 'primary.dark',
                      boxShadow: 'none',
                    },
                  },
                }}
              />
            );
          })}
      </Box>
    </Box>
  );
}
