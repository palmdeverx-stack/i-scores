import type { Editor } from '@tiptap/react';

import { useId, useState } from 'react';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import {
  readDocumentImageSource,
  DOCUMENT_BODY_HTML_LIMIT,
  DOCUMENT_IMAGE_DATA_LIMIT,
  DOCUMENT_IMAGE_UPLOAD_LIMIT,
} from 'src/lib/document-image';

import { Field } from 'src/components/hook-form';

const ACCEPT = { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'] };

async function prepareImage(file: File, limit: number) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('ไม่สามารถเตรียมรูปภาพได้');
    for (const maxSide of [800, 640, 480, 320, 200]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (file.type === 'image/png') {
        const png = canvas.toDataURL('image/png');
        if (png.length <= limit && readDocumentImageSource(png)) {
          return { src: png, width: canvas.width, height: canvas.height };
        }
        context.globalCompositeOperation = 'destination-over';
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.globalCompositeOperation = 'source-over';
      }
      const src = canvas.toDataURL('image/jpeg', 0.78);
      if (src.length <= limit && readDocumentImageSource(src)) {
        return { src, width: canvas.width, height: canvas.height };
      }
    }
    throw new Error('พื้นที่เอกสารไม่พอสำหรับรูปนี้ ลองเลือกรูปที่เล็กลง');
  } finally {
    bitmap.close();
  }
}

export function DocumentImageDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const id = useId();
  const picker = useForm<{ image: File | null }>({ defaultValues: { image: null } });
  const image = useWatch({ control: picker.control, name: 'image' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function insert() {
    if (!image || pending || editor.isDestroyed) return;
    setPending(true);
    setError('');
    try {
      const limit = Math.min(
        DOCUMENT_IMAGE_DATA_LIMIT,
        DOCUMENT_BODY_HTML_LIMIT - editor.getHTML().length - 256
      );
      const prepared = await prepareImage(image, limit);
      if (editor.isDestroyed) return;
      const imageMarkupLength = prepared.src.length + 256;
      if (editor.getHTML().length + imageMarkupLength > DOCUMENT_BODY_HTML_LIMIT) {
        throw new Error('พื้นที่เอกสารไม่พอสำหรับรูปนี้');
      }
      if (!editor.chain().focus().setImage(prepared).run()) {
        throw new Error('แทรกรูปภาพตรงตำแหน่งนี้ไม่ได้');
      }
      onClose();
    } catch (cause) {
      setError(
        cause instanceof DOMException
          ? 'ไม่สามารถอ่านรูปภาพนี้ได้'
          : cause instanceof Error
            ? cause.message
            : 'แทรกรูปภาพไม่สำเร็จ'
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={pending ? undefined : onClose}
      aria-labelledby={id}
    >
      <DialogTitle id={id}>แทรกรูปภาพ</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <FormProvider {...picker}>
          <Field.Upload
            name="image"
            accept={ACCEPT}
            maxSize={DOCUMENT_IMAGE_UPLOAD_LIMIT}
            disabled={pending}
            onDelete={() => picker.setValue('image', null)}
            helperText="รองรับไฟล์ JPG หรือ PNG ไม่เกิน 5 MB ระบบจะย่อรูปก่อนแทรก"
          />
        </FormProvider>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          ยกเลิก
        </Button>
        <Button variant="contained" loading={pending} disabled={!image} onClick={insert}>
          แทรก
        </Button>
      </DialogActions>
    </Dialog>
  );
}
