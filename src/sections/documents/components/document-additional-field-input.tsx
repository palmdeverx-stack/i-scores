'use client';

import type { CustomDocumentFieldKind, DocumentFieldOptionSource } from 'src/lib/document-fields';

import { useRef, useEffect, useEffectEvent } from 'react';
import { useForm, useWatch, FormProvider, useFormContext } from 'react-hook-form';

import Stack from '@mui/material/Stack';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';

import { documentEditorText } from 'src/lib/document-rich-text';
import { isMultiDocumentField, readDocumentFieldSelections } from 'src/lib/document-fields';

import { Field } from 'src/components/hook-form';

import { useDocumentMasterOptions } from './document-master-field-input';

type Value = string | number | boolean | string[] | null;

function inputValue(kind: CustomDocumentFieldKind, value: string): Value {
  if (isMultiDocumentField(kind)) return readDocumentFieldSelections(value);
  if (kind === 'checkbox' || kind === 'switch') return value === 'ใช่';
  if (kind === 'number-input' || kind === 'slider' || kind === 'rating') {
    return value && Number.isFinite(Number(value)) ? Number(value) : 0;
  }
  if (kind === 'editor') return documentEditorText(value);
  return value;
}

function textValue(kind: CustomDocumentFieldKind, value: Value): string {
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : '';
  if (typeof value === 'boolean') return value ? 'ใช่' : 'ไม่ใช่';
  if (kind === 'editor' && typeof value === 'string') {
    const body = new DOMParser().parseFromString(value, 'text/html').body;
    body.querySelectorAll('br').forEach((node) => node.replaceWith('\n'));
    body.querySelectorAll('p, li, h1, h2, h3, blockquote').forEach((node) => node.append('\n'));
    return body.textContent?.trim() ?? '';
  }
  return value == null ? '' : String(value);
}

export function DocumentAdditionalFieldInput({
  name,
  label,
  kind,
  source,
  schoolId,
  disabled,
  autoFocus,
}: {
  name: string;
  label: string;
  kind: CustomDocumentFieldKind;
  source?: DocumentFieldOptionSource;
  schoolId: string;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const parent = useFormContext();
  const initialValue = parent.getValues(name);
  const local = useForm<{ entry: Value }>({
    defaultValues: {
      entry: inputValue(kind, typeof initialValue === 'string' ? initialValue : ''),
    },
  });
  const entry = useWatch({ control: local.control, name: 'entry' });
  const previous = useRef(JSON.stringify(entry));
  const sync = useEffectEvent((value: Value) => {
    parent.setValue(name, textValue(kind, value), { shouldDirty: true, shouldValidate: true });
  });
  useEffect(() => {
    const current = JSON.stringify(entry);
    if (previous.current === current) return;
    previous.current = current;
    sync(entry);
  }, [entry]);

  const catalog = useDocumentMasterOptions(source, schoolId, disabled);
  const selected = Array.isArray(entry) ? entry : typeof entry === 'string' && entry ? [entry] : [];
  const options = [...new Set([...(catalog.data ?? []).map((item) => item.name), ...selected])].map(
    (value) => ({ label: value, value })
  );
  const common = { name: 'entry', label, disabled };
  let input;
  switch (kind) {
    case 'select':
      input = (
        <Field.Select {...common} autoFocus={autoFocus}>
          <MenuItem value="">ไม่ระบุ</MenuItem>
          {options.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </Field.Select>
      );
      break;
    case 'radio-group':
      input = (
        <Field.RadioGroup {...common} options={options} slotProps={{ wrapper: { disabled } }} />
      );
      break;
    case 'multi-select':
      input = <Field.MultiSelect {...common} options={options} />;
      break;
    case 'multi-checkbox':
      input = (
        <Field.MultiCheckbox {...common} options={options} slotProps={{ checkbox: { disabled } }} />
      );
      break;
    case 'multi-switch':
      input = (
        <Field.MultiSwitch {...common} options={options} slotProps={{ switch: { disabled } }} />
      );
      break;
    case 'checkbox':
      input = <Field.Checkbox {...common} />;
      break;
    case 'switch':
      input = <Field.Switch {...common} />;
      break;
    case 'number-input':
      input = <Field.NumberInput {...common} />;
      break;
    case 'slider':
      input = (
        <Field.Slider name="entry" aria-label={label} disabled={disabled} min={0} max={100} />
      );
      break;
    case 'rating':
      input = <Field.Rating name="entry" aria-label={label} disabled={disabled} />;
      break;
    case 'code':
      input = (
        <Field.Code
          name="entry"
          aria-label={label}
          slotProps={{ textField: { disabled } }}
          autoFocus={autoFocus}
        />
      );
      break;
    case 'phone-input':
      input = <Field.Phone {...common} />;
      break;
    case 'country-select':
      input = <Field.CountrySelect {...common} />;
      break;
    case 'editor':
      input = disabled ? (
        <Typography sx={{ whiteSpace: 'pre-wrap' }}>{initialValue}</Typography>
      ) : (
        <Field.Editor name="entry" placeholder={label} allowMedia={false} changeDelay={0} />
      );
      break;
    default:
      return null;
  }

  return (
    <FormProvider {...local}>
      <Stack spacing={0.5}>
        {['slider', 'rating', 'code', 'editor'].includes(kind) && (
          <Typography variant="body2">{label}</Typography>
        )}
        {input}
        {!disabled && catalog.isFetching && (
          <Typography variant="caption">กำลังโหลดรายการ…</Typography>
        )}
        {!disabled && catalog.isError && (
          <Typography color="error" variant="caption">
            โหลดรายการไม่สำเร็จ
          </Typography>
        )}
      </Stack>
    </FormProvider>
  );
}
