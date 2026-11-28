'use client';

import { useRef, useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Slider from '@mui/material/Slider';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { DOCUMENT_IMAGE_DATA_LIMIT } from 'src/lib/document-image';

import { RemixIcon } from 'src/components/remix-icon';

// ----------------------------------------------------------------------

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  showInkControls?: boolean;
};

type Point = { x: number; y: number };

function penCursor(color: string) {
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M3 21l1.5-6L16 3.5a2 2 0 0 1 2.8 0l1.7 1.7a2 2 0 0 1 0 2.8L9 19.5 3 21z" fill="${color}" stroke="white" stroke-linejoin="round"/><path d="m14 5.5 4.5 4.5M4.5 15 9 19.5" fill="none" stroke="white"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(icon)}") 3 21, crosshair`;
}

export function SignaturePad({ value, onChange, disabled, showInkControls = false }: Props) {
  const resolution = showInkControls ? 2 : 1;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Path2D[]>([]);
  const activeStroke = useRef<{ path: Path2D; point: Point; end: Point; moved: boolean } | null>(
    null
  );
  const [drawing, setDrawing] = useState(false);
  const [inkColor, setInkColor] = useState('#172B4D');
  const [lineWidth, setLineWidth] = useState(4);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const bounds = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    const canvas = canvasRef.current!;
    const context = canvas.getContext('2d');
    if (!context) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    const stroke = new Path2D();
    stroke.moveTo(point.x, point.y);
    activeStroke.current = { path: stroke, point, end: point, moved: false };
    context.strokeStyle = inkColor;
    context.lineWidth = lineWidth * resolution;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    setDrawing(true);
  };

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStroke.current;
    if (!stroke || disabled) return;
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;

    const point = pointFromEvent(event);
    const midpoint = { x: (stroke.point.x + point.x) / 2, y: (stroke.point.y + point.y) / 2 };
    stroke.path.quadraticCurveTo(stroke.point.x, stroke.point.y, midpoint.x, midpoint.y);
    context.beginPath();
    context.moveTo(stroke.end.x, stroke.end.y);
    context.quadraticCurveTo(stroke.point.x, stroke.point.y, midpoint.x, midpoint.y);
    context.stroke();
    stroke.end = midpoint;
    stroke.point = point;
    stroke.moved = true;
  };

  const finishDrawing = () => {
    const stroke = activeStroke.current;
    if (!stroke) return;
    activeStroke.current = null;
    setDrawing(false);
    if (stroke.moved) {
      stroke.path.lineTo(stroke.point.x, stroke.point.y);
      strokes.current.push(stroke.path);
      redraw(inkColor, lineWidth);
    }
  };

  const redraw = (color: string, width: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !strokes.current.length) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = color;
    context.lineWidth = width * resolution;
    strokes.current.forEach((stroke) => context.stroke(stroke));
    const image = canvas.toDataURL('image/png');
    if (!showInkControls || image.length <= DOCUMENT_IMAGE_DATA_LIMIT) {
      onChange(image);
      return;
    }

    const exportCanvas = document.createElement('canvas');
    for (const scale of [0.75, 0.5, 0.375]) {
      exportCanvas.width = Math.round(canvas.width * scale);
      exportCanvas.height = Math.round(canvas.height * scale);
      const exportContext = exportCanvas.getContext('2d');
      if (!exportContext) break;
      exportContext.scale(scale, scale);
      exportContext.strokeStyle = color;
      exportContext.lineWidth = width * resolution;
      exportContext.lineCap = 'round';
      exportContext.lineJoin = 'round';
      strokes.current.forEach((stroke) => exportContext.stroke(stroke));
      const resized = exportCanvas.toDataURL('image/png');
      if (resized.length <= DOCUMENT_IMAGE_DATA_LIMIT) {
        onChange(resized);
        return;
      }
    }
    onChange(image);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    strokes.current = [];
    onChange('');
  };

  return (
    <Box>
      {showInkControls && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1.5 }}>
          <Box sx={{ flex: 1, minWidth: 0, px: 1 }}>
            <Typography variant="caption">ความหนาเส้น</Typography>
            <Slider
              size="small"
              aria-label="ความหนาเส้น"
              min={2}
              max={10}
              step={1}
              value={lineWidth}
              valueLabelDisplay="auto"
              disabled={disabled || drawing}
              onChange={(_, next) => {
                if (typeof next !== 'number') return;
                setLineWidth(next);
                redraw(inkColor, next);
              }}
            />
          </Box>
          <TextField
            select
            size="small"
            label="สีหมึก"
            value={inkColor}
            disabled={disabled || drawing}
            onChange={(event) => {
              const color = event.target.value;
              setInkColor(color);
              redraw(color, lineWidth);
            }}
            sx={{ minWidth: 110 }}
          >
            <MenuItem value="#172B4D">น้ำเงินเข้ม</MenuItem>
            <MenuItem value="#1D4ED8">น้ำเงิน</MenuItem>
            <MenuItem value="#161616">ดำ</MenuItem>
            <MenuItem value="#B42318">แดง</MenuItem>
          </TextField>
        </Box>
      )}
      <Box
        sx={{
          height: 198,
          position: 'relative',
          overflow: 'hidden',
          userSelect: 'none',
          borderRadius: 2,
          bgcolor: 'common.white',
          border: '1px dashed',
          borderColor: 'text.disabled',
          '&::before': {
            content: '""',
            position: 'absolute',
            top: '82%',
            insetInline: '8%',
            borderTop: '1px dashed',
            borderColor: 'divider',
            pointerEvents: 'none',
          },
        }}
      >
        <canvas
          ref={canvasRef}
          width={1000 * resolution}
          height={260 * resolution}
          aria-label="พื้นที่สำหรับเซ็นลายเซ็น"
          draggable={false}
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={finishDrawing}
          onPointerCancel={finishDrawing}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            display: 'block',
            cursor: disabled ? 'default' : penCursor(inkColor),
            touchAction: 'none',
          }}
        />
        {!value && (
          <Typography
            variant="body2"
            sx={{
              top: '50%',
              left: '50%',
              pointerEvents: 'none',
              position: 'absolute',
              color: 'text.disabled',
              transform: 'translate(-50%, -50%)',
            }}
          >
            เซ็นชื่อภายในกรอบ
          </Typography>
        )}
      </Box>
      <Box sx={{ mt: 1, display: 'flex', justifyContent: 'space-between' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          ใช้เมาส์ นิ้ว หรือปากกาสไตลัสในการเซ็น
        </Typography>
        <Button
          type="button"
          size="small"
          color="inherit"
          disabled={disabled || !value}
          startIcon={<RemixIcon icon="solar:restart-bold" />}
          onClick={clear}
        >
          ล้างลายเซ็น
        </Button>
      </Box>
    </Box>
  );
}
