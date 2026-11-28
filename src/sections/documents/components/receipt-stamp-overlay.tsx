'use client';

import type {
  IncomingRegistration,
  IncomingReceiptStampPosition,
} from '../incoming-registration-schema';

import { useRef, useState } from 'react';

import Box from '@mui/material/Box';

import { RiDragDropLine } from 'src/components/remix-icon';

import {
  RECEIPT_STAMP_COLOR,
  RECEIPT_STAMP_WIDTH,
  RECEIPT_STAMP_HEIGHT,
  formatIncomingReceiptDate,
  RECEIPT_STAMP_WIDTH_FRACTION,
  RECEIPT_STAMP_HEIGHT_FRACTION,
} from '../incoming-registration-schema';

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-0.02, 0],
  ArrowRight: [0.02, 0],
  ArrowUp: [0, -0.02],
  ArrowDown: [0, 0.02],
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function ReceiptStampOverlay({
  registration,
  position,
  disabled,
  move,
}: {
  registration: Pick<
    IncomingRegistration,
    'receiptStampSchoolName' | 'receiptStampColor' | 'registrationNumber' | 'receivedDate' | 'receivedTime'
  >;
  position: IncomingReceiptStampPosition;
  disabled: boolean;
  move: (position: IncomingReceiptStampPosition) => void;
}) {
  const pointer = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const [offset, setOffset] = useState<IncomingReceiptStampPosition | null>(null);
  const shown = offset ?? position;

  function getPosition(x: number, y: number) {
    const origin = pointer.current;
    return origin && {
      x: clamp(position.x + (x - origin.x) / origin.width),
      y: clamp(position.y + (y - origin.y) / origin.height),
    };
  }

  return (
    <Box sx={{ position: 'absolute', inset: 0, containerType: 'size', pointerEvents: 'none' }}>
      <Box
        component="button"
        type="button"
        aria-label="ย้ายตรารับเข้า ใช้ปุ่มลูกศรเพื่อเลื่อนตำแหน่ง"
        aria-disabled={disabled}
        onPointerDown={(event) => {
          const paper = event.currentTarget.parentElement?.getBoundingClientRect();
          if (disabled || event.button !== 0 || !paper) return;
          const stamp = event.currentTarget.getBoundingClientRect();
          pointer.current = {
            x: event.clientX,
            y: event.clientY,
            width: Math.max(1, paper.width - stamp.width),
            height: Math.max(1, paper.height - stamp.height),
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => setOffset(getPosition(event.clientX, event.clientY))}
        onPointerUp={(event) => {
          const next = getPosition(event.clientX, event.clientY);
          pointer.current = null;
          setOffset(null);
          if (next && (next.x !== position.x || next.y !== position.y)) move(next);
        }}
        onLostPointerCapture={() => {
          pointer.current = null;
          setOffset(null);
        }}
        onKeyDown={(event) => {
          const direction = directions[event.key];
          if (disabled || !direction) return;
          event.preventDefault();
          move({ x: clamp(position.x + direction[0]), y: clamp(position.y + direction[1]) });
        }}
        sx={{
          display: 'block',
          position: 'absolute',
          left: `${shown.x * 100}%`,
          top: `${shown.y * 100}%`,
          transform: `translate(-${shown.x * 100}%, -${shown.y * 100}%)`,
          width: `min(${RECEIPT_STAMP_WIDTH_FRACTION * 100}cqw, ${RECEIPT_STAMP_HEIGHT_FRACTION * 100 * RECEIPT_STAMP_WIDTH / RECEIPT_STAMP_HEIGHT}cqh)`,
          aspectRatio: `${RECEIPT_STAMP_WIDTH} / ${RECEIPT_STAMP_HEIGHT}`,
          p: 0,
          border: 0,
          containerType: 'inline-size',
          bgcolor: 'transparent',
          color: registration.receiptStampColor ?? RECEIPT_STAMP_COLOR,
          fontFamily: '"LINE Seed Sans TH", sans-serif',
          cursor: disabled ? 'default' : 'grab',
          '&:active': { cursor: 'grabbing' },
          pointerEvents: disabled ? 'none' : 'auto',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        {!disabled && (
          <Box
            component="span"
            sx={{
              position: 'absolute',
              top: 0,
              ...(shown.x < 0.5 ? { left: 'calc(100% + 4px)' } : { right: 'calc(100% + 4px)' }),
              zIndex: 1,
              display: 'flex',
            }}
          >
            <RiDragDropLine size={16} aria-hidden />
          </Box>
        )}
        <Box
          component="span"
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            border: '0.64cqw solid currentColor',
            p: '3.9cqw',
            fontSize: '4.67cqw',
            lineHeight: 1.15,
            textAlign: 'left',
          }}
        >
          <Box
            component="span"
            sx={{
              textAlign: 'center',
              fontWeight: 700,
              fontSize: '5.17cqw',
              overflow: 'hidden',
              display: '-webkit-box',
              WebkitBoxOrient: 'vertical',
              WebkitLineClamp: 2,
            }}
          >
            {registration.receiptStampSchoolName}
          </Box>
          {[
            ['รับเลขที่', registration.registrationNumber],
            ['วันที่', registration.receivedDate ? formatIncomingReceiptDate(registration.receivedDate) : '—'],
            ['เวลา', registration.receivedTime],
          ].map(([label, value]) => (
            <Box component="span" key={label} sx={{ display: 'flex', gap: '2.5cqw' }}>
              <Box component="span">{label}</Box>
              <Box
                component="span"
                sx={{
                  flex: 1,
                  pb: '1cqw',
                  fontWeight: 700,
                  borderBottom: '0.28cqw dotted currentColor',
                }}
              >
                {value}
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
