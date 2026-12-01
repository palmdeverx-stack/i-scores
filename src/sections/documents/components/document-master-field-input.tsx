'use client';

import type { ReactNode } from 'react';
import type { DocumentFieldOptionSource } from 'src/lib/document-fields';

import { useQuery } from '@tanstack/react-query';
import { useWatch, useFormContext } from 'react-hook-form';

import { Field } from 'src/components/hook-form';

export function useDocumentMasterOptions(
  source: DocumentFieldOptionSource | undefined,
  schoolId: string,
  disabled?: boolean
) {
  return useQuery({
    queryKey: ['document-field-source', source, schoolId],
    enabled: Boolean(source && source !== 'manual' && schoolId && !disabled),
    queryFn: async ({ signal }) => {
      if (!source || source === 'manual') return [];
      const query = new URLSearchParams({ options: source });
      const response = await fetch(`/api/documents/fields?${query}`, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('โหลดตัวเลือกไม่สำเร็จ');
      return (await response.json()).items as { id: string; name: string }[];
    },
  });
}

export function DocumentMasterFieldInput({
  name,
  id,
  label,
  source,
  schoolId,
  disabled,
  autoFocus,
  editableText = false,
  children,
}: {
  name: string;
  id?: string;
  label: string;
  source?: DocumentFieldOptionSource;
  schoolId: string;
  disabled?: boolean;
  autoFocus?: boolean;
  editableText?: boolean;
  children?: ReactNode;
}) {
  const { control, setValue } = useFormContext();
  const value = useWatch({ control, name });
  const catalog = useDocumentMasterOptions(source, schoolId, disabled);
  if (!source || source === 'manual') return children;
  const values = [...new Set((catalog.data ?? []).map(({ name: option }) => option))];

  const selected = typeof value === 'string' ? value : '';
  const options = (selected && !values.includes(selected) ? [selected, ...values] : values).map(
    (option) => ({ id: option, name: option })
  );

  return (
    <Field.Autocomplete
      id={id}
      name={name}
      label={label}
      options={options}
      {...(editableText
        ? { freeSoloText: true, forcePopupIcon: true }
        : {
            value: options.find((option) => option.id === selected) ?? null,
            onChange: (_: unknown, option: { id: string } | null) =>
              setValue(name, option?.id ?? '', { shouldDirty: true, shouldValidate: true }),
          })}
      disabled={disabled}
      loading={catalog.isFetching}
      loadingText="กำลังโหลดรายการ…"
      noOptionsText={schoolId ? 'ไม่พบรายการ' : 'เลือกข้อมูลได้เมื่อเปิดในโรงเรียน'}
      slotProps={{ textfield: { autoFocus, ...(catalog.isError && { error: true }) } }}
      helperText={catalog.isError ? 'โหลดตัวเลือกไม่สำเร็จ' : undefined}
    />
  );
}
