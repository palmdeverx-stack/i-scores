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
import { uploadClasses } from 'src/components/upload/classes';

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

export type DocumentImageTarget = { position: number; src: string };

export function DocumentImageDialog({
  editor,
  onClose,
  replaceTarget,
}: {
  editor: Editor;
  onClose: () => void;
  replaceTarget?: DocumentImageTarget;
}) {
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
      const replacedLength = replaceTarget?.src.length ?? 0;
      const limit = Math.min(
        DOCUMENT_IMAGE_DATA_LIMIT,
        DOCUMENT_BODY_HTML_LIMIT - editor.getHTML().length + replacedLength - 256
      );
      const prepared = await prepareImage(image, limit);
      if (editor.isDestroyed) return;
      const imageMarkupLength = prepared.src.length + 256;
      if (editor.getHTML().length - replacedLength + imageMarkupLength > DOCUMENT_BODY_HTML_LIMIT) {
        throw new Error('พื้นที่เอกสารไม่พอสำหรับรูปนี้');
      }
      if (replaceTarget) {
        const node = editor.state.doc.nodeAt(replaceTarget.position);
        if (
          !editor.isEditable ||
          node?.type.name !== 'image' ||
          node.attrs.src !== replaceTarget.src
        ) {
          throw new Error('ไม่พบรูปภาพเดิมในตำแหน่งนี้');
        }
        const scale = Math.min(
          (Number(node.attrs.width) || prepared.width) / prepared.width,
          999 / prepared.height
        );
        editor.view.dispatch(
          editor.state.tr.setNodeMarkup(replaceTarget.position, undefined, {
            ...node.attrs,
            src: prepared.src,
            width: Math.max(1, Math.round(prepared.width * scale)),
            height: Math.max(1, Math.round(prepared.height * scale)),
          })
        );
      } else if (!editor.chain().focus().setImage(prepared).run()) {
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
      <DialogTitle id={id}>{replaceTarget ? 'แทนที่รูปภาพ' : 'แทรกรูปภาพ'}</DialogTitle>
      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <FormProvider {...picker}>
          <Field.Upload
            name="image"
            sx={{
              [`& .${uploadClasses.preview.single} img`]: { objectFit: 'contain' },
            }}
            accept={ACCEPT}
            maxSize={DOCUMENT_IMAGE_UPLOAD_LIMIT}
            disabled={pending}
            onDelete={() => picker.setValue('image', null)}
            helperText={
              replaceTarget
                ? 'รองรับไฟล์ JPG หรือ PNG ไม่เกิน 5 MB'
                : 'รองรับไฟล์ JPG หรือ PNG ไม่เกิน 5 MB ระบบจะย่อรูปก่อนแทรก'
            }
          />
        </FormProvider>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending}>
          ยกเลิก
        </Button>
        <Button variant="contained" loading={pending} disabled={!image} onClick={insert}>
          {replaceTarget ? 'แทนที่' : 'แทรก'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
