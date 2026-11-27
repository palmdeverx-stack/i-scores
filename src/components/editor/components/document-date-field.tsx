import type { Dayjs } from 'dayjs';
import type { Editor } from '@tiptap/react';

import { z } from 'zod';
import dayjs from 'dayjs';
import { useId, useState, useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, FormProvider } from 'react-hook-form';

import Dialog from '@mui/material/Dialog';
import { Stack, Button } from '@mui/material';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';

import { ThaiDateAdapter } from 'src/locales/thai-date-adapter';
import { formatElectronicSignatureDate } from 'src/lib/document-electronic-signatures';

import { Field } from 'src/components/hook-form';

const schema = z.object({
  date: z
    .union([z.string(), z.custom<Dayjs>((value) => dayjs.isDayjs(value)), z.null()])
    .refine((value) => value !== null && value !== '', { message: 'กรุณาเลือกวันที่' })
    .refine((value) => value === null || dayjs(value).isValid(), {
      message: 'กรุณาระบุวันที่ให้ถูกต้อง',
    })
    .transform((value) => dayjs(value).format('YYYY-MM-DD'))
    .pipe(z.iso.date({ error: 'กรุณาระบุวันที่ให้ถูกต้อง' })),
});

const placeholder = '[วัน เดือน ปี]';
const thaiMonths = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('th-TH', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month, 1))
  )
);
const dateField = new RegExp(
  `^\\s*(?:ที่\\s.*?)?วันที่\\s*(\\[วัน เดือน ปี\\]|(\\d{1,2}) (${thaiMonths.join('|')}) (\\d{4}))`,
  'g'
);

export function parseDocumentThaiDate(value: string) {
  const parts = /^(\d{1,2}) (\S+) (\d{4})$/.exec(value);
  if (!parts) return null;
  const month = thaiMonths.indexOf(parts[2]);
  if (month < 0) return null;
  const date = dayjs(new Date(Number(parts[3]) - 543, month, Number(parts[1])));
  return formatElectronicSignatureDate(date.format('YYYY-MM-DD')) === value ? date : null;
}

export function DocumentDateField({
  editor,
  onDateChange,
}: {
  editor: Editor;
  onDateChange?: (date: string) => void;
}) {
  const titleId = useId();
  const [target, setTarget] = useState<{ from: number; to: number; text: string } | null>(null);
  const methods = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { date: null },
  });
  const { reset } = methods;

  useEffect(() => {
    const { view } = editor;
    const open = (event: MouseEvent) => {
      if (!editor.isEditable || event.button !== 0 || !(event.target instanceof Element)) return;
      if (!event.target.closest('p')) return;
      const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!hit) return;

      const point = view.state.doc.resolve(hit.pos);
      if (!point.parent.isTextblock) return;
      const text = point.parent.textBetween(0, point.parent.content.size, '', '\ufffc');
      for (const match of text.matchAll(dateField)) {
        const value = match[1];
        const start = match.index + match[0].length - value.length;
        const end = start + value.length;
        if (point.parentOffset < start || point.parentOffset > end) continue;
        const previous = value === placeholder ? null : parseDocumentThaiDate(value);
        reset({ date: previous ?? dayjs() });
        setTarget({ from: point.start() + start, to: point.start() + end, text: value });
        break;
      }
    };
    view.dom.addEventListener('click', open);
    return () => view.dom.removeEventListener('click', open);
  }, [editor, reset]);

  if (!target) return null;

  function applyDate(date: string) {
    if (!target || editor.isDestroyed || !editor.isEditable) return;
    const { doc, schema: editorSchema, tr } = editor.state;
    const { from, to, text } = target;
    if (to <= doc.content.size && doc.textBetween(from, to) === text) {
      const marks = doc.resolve(from + 1).marks();
      const value = date ? formatElectronicSignatureDate(date) : placeholder;
      editor.view.dispatch(tr.replaceWith(from, to, editorSchema.text(value, marks)));
      onDateChange?.(date);
    }
    setTarget(null);
  }

  const submit = methods.handleSubmit(({ date }) => applyDate(date));

  return (
    <Dialog open fullWidth maxWidth="xs" aria-labelledby={titleId} onClose={() => setTarget(null)}>
      <DialogTitle id={titleId}>เลือกวันที่เอกสาร</DialogTitle>
      <FormProvider {...methods}>
        <Stack
          component="form"
          noValidate
          onSubmit={(event) => {
            event.stopPropagation();
            void submit(event);
          }}
        >
          <DialogContent dividers>
            <Stack sx={{ py: 2 }}>
              <LocalizationProvider dateAdapter={ThaiDateAdapter} adapterLocale="th">
                <Field.DatePicker
                  name="date"
                  label="วันที่ (พ.ศ.)"
                  required
                  format="D MMMM YYYY"
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </LocalizationProvider>
            </Stack>
          </DialogContent>
          <DialogActions>
            {target.text !== placeholder && (
              <Button
                type="button"
                color="error"
                sx={{ mr: 'auto' }}
                onClick={() => applyDate('')}
              >
                เอาวันที่ออก
              </Button>
            )}
            <Button type="button" onClick={() => setTarget(null)}>
              ยกเลิก
            </Button>
            <Button type="submit" variant="contained">
              ใช้วันที่นี้
            </Button>
          </DialogActions>
        </Stack>
      </FormProvider>
    </Dialog>
  );
}
