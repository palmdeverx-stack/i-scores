'use client';

import type { ReactNode } from 'react';
import type { DirectiveBounds, DirectivePosition } from './incoming-directive-pdf';

import { useRef, useState, useLayoutEffect } from 'react';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import ClickAwayListener from '@mui/material/ClickAwayListener';

import { CSS_PX_TO_POINTS } from 'src/lib/document-text-format';
import { DOCUMENT_SIGNATURE_LINE_HEIGHT } from 'src/lib/document-signature-slot';
import {
  INCOMING_DIRECTIVE_FONT_SIZE,
  INCOMING_DIRECTIVE_FONT_FAMILY,
  INCOMING_DIRECTIVE_BLOCK_TOP_PT,
  INCOMING_DIRECTIVE_BLOCK_WIDTH_PT,
  INCOMING_DIRECTIVE_BLOCK_BOTTOM_PT,
  INCOMING_DIRECTIVE_BLOCK_PADDING_PT,
} from 'src/lib/document-directive-block';

import { documentBlockFrameSx } from 'src/components/editor/styles';
import { RiMore2Line, RiDragDropLine } from 'src/components/remix-icon';
import {
  DocumentBlockMenu,
  DocumentBlockDateDialog,
} from 'src/components/editor/components/document-signature-actions';

export const directiveContentSx = {
  width: INCOMING_DIRECTIVE_BLOCK_WIDTH_PT / CSS_PX_TO_POINTS,
  boxSizing: 'border-box',
  zoom: 'var(--directive-editor-scale, 1)',
  px: `${INCOMING_DIRECTIVE_BLOCK_PADDING_PT / CSS_PX_TO_POINTS}px`,
  pt: `${INCOMING_DIRECTIVE_BLOCK_TOP_PT / CSS_PX_TO_POINTS}px`,
  pb: `${INCOMING_DIRECTIVE_BLOCK_BOTTOM_PT / CSS_PX_TO_POINTS}px`,
  color: '#18232d',
  fontFamily: INCOMING_DIRECTIVE_FONT_FAMILY,
  fontSize: INCOMING_DIRECTIVE_FONT_SIZE,
  lineHeight: DOCUMENT_SIGNATURE_LINE_HEIGHT,
  textAlign: 'center',
  overflowWrap: 'anywhere',
  '& p': { m: 0 },
  '& img': { maxWidth: '100%', objectFit: 'contain', verticalAlign: 'middle' },
} as const;

export function DirectivePreviewControls({
  block,
  html,
  move,
  edit,
  editText,
  remove,
  blockDate,
  changeDate,
  textEditor,
  disabled,
  onFinishTextEdit,
  showBorder = true,
}: {
  block: DirectiveBounds;
  html: string;
  move: (position: DirectivePosition) => void;
  edit: () => void;
  editText?: () => void;
  remove: () => void;
  blockDate?: string;
  changeDate: (date?: string) => void;
  textEditor?: ReactNode;
  disabled: boolean;
  onFinishTextEdit?: () => void;
  showBorder?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [offset, setOffset] = useState<DirectivePosition | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [dateOpen, setDateOpen] = useState(false);
  function position(dx: number, dy: number): DirectivePosition {
    return {
      id: block.id,
      x: Math.max(0, Math.min(1 - block.width, block.x + dx)),
      y: Math.max(0, Math.min(1 - block.height, block.y + dy)),
    };
  }

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return undefined;
    const updateScale = () => {
      const width = element.clientWidth;
      if (width) {
        element.style.setProperty(
          '--directive-editor-scale',
          String((width * CSS_PX_TO_POINTS) / INCOMING_DIRECTIVE_BLOCK_WIDTH_PT)
        );
      }
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const displayed = offset ?? block;
  return (
    <ClickAwayListener
      onClickAway={(event) => {
        if (event.target instanceof Element && event.target.closest('[data-document-inline-toolbar]')) {
          return;
        }
        if (textEditor) onFinishTextEdit?.();
      }}
    >
      <Box
        ref={frame}
        inert={disabled}
        sx={{
          position: 'absolute',
          left: `${displayed.x * 100}%`,
          top: `${displayed.y * 100}%`,
          width: `${block.width * 100}%`,
          minHeight: `${block.height * 100}%`,
          display: 'flex',
          flexDirection: 'column',
          pointerEvents: 'none',
          ...(showBorder ? documentBlockFrameSx : { boxSizing: 'border-box' }),
          ...(textEditor && { zIndex: 3, bgcolor: 'common.white' }),
          ...(offset && { zIndex: 2 }),
          ...(showBorder && (textEditor || offset || menu) && { borderColor: 'primary.main' }),
        }}
      >
        <Stack
          direction="row"
          sx={{
            visibility: disabled ? 'hidden' : 'visible',
            pt: 0.5,
            pl: 0.75,
            width: 'fit-content',
            pointerEvents: 'auto',
            position: 'absolute',
            top: 0,
            left: 0,
            zIndex: 1,
          }}
        >
          <Tooltip title="ลากเพื่อย้ายบล็อกเกษียน">
            <IconButton
              aria-label="ย้ายบล็อกเกษียน"
              size="small"
              color="primary"
              sx={{ touchAction: 'none', cursor: 'grab', '&:active': { cursor: 'grabbing' } }}
              onPointerDown={(event) => {
                const paper = frame.current?.parentElement?.getBoundingClientRect();
                if (event.button !== 0 || !paper?.width || !paper.height) return;
                pointer.current = {
                  x: event.clientX,
                  y: event.clientY,
                  width: paper.width,
                  height: paper.height,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                const origin = pointer.current;
                if (origin)
                  setOffset(
                    position(
                      (event.clientX - origin.x) / origin.width,
                      (event.clientY - origin.y) / origin.height
                    )
                  );
              }}
              onPointerUp={(event) => {
                const origin = pointer.current;
                pointer.current = null;
                setOffset(null);
                if (!origin || (event.clientX === origin.x && event.clientY === origin.y)) return;
                move(
                  position(
                    (event.clientX - origin.x) / origin.width,
                    (event.clientY - origin.y) / origin.height
                  )
                );
              }}
              onLostPointerCapture={() => {
                pointer.current = null;
                setOffset(null);
              }}
              onKeyDown={(event) => {
                const directions: Record<string, [number, number]> = {
                  ArrowLeft: [-0.02, 0],
                  ArrowRight: [0.02, 0],
                  ArrowUp: [0, -0.02],
                  ArrowDown: [0, 0.02],
                };
                const direction = directions[event.key];
                if (!direction) return;
                event.preventDefault();
                move(position(...direction));
              }}
            >
              <RiDragDropLine size={18} aria-hidden />
            </IconButton>
          </Tooltip>
          <Tooltip title="เมนูบล็อกเกษียน">
            <IconButton
              size="small"
              color="primary"
              aria-label="เมนูบล็อกเกษียน"
              aria-haspopup="menu"
              onClick={(event) => setMenu(event.currentTarget)}
            >
              <RiMore2Line size={18} aria-hidden />
            </IconButton>
          </Tooltip>
        </Stack>
        {textEditor ?? (
          <>
            <Box dangerouslySetInnerHTML={{ __html: html }} sx={directiveContentSx} />
            <Box
              component="button"
              type="button"
              aria-label="แก้ไขบล็อกเกษียน"
              onClick={editText ?? edit}
              sx={{
                position: 'absolute',
                inset: 0,
                p: 0,
                border: 0,
                borderRadius: 'inherit',
                bgcolor: 'transparent',
                cursor: 'text',
                pointerEvents: offset ? 'none' : 'auto',
              }}
            />
          </>
        )}
        <DocumentBlockMenu
          kind="directive"
          anchor={menu}
          onClose={() => setMenu(null)}
          onEdit={() => {
            setMenu(null);
            edit();
          }}
          onDate={() => {
            if (textEditor) onFinishTextEdit?.();
            setMenu(null);
            setDateOpen(true);
          }}
          onRemove={() => {
            setMenu(null);
            remove();
          }}
        />
        {dateOpen && (
          <DocumentBlockDateDialog
            initialDate={blockDate}
            onClose={() => setDateOpen(false)}
            onInsert={(date) => {
              setDateOpen(false);
              changeDate(date);
            }}
            onRemoveDate={() => {
              setDateOpen(false);
              changeDate();
            }}
          />
        )}
      </Box>
    </ClickAwayListener>
  );
}
