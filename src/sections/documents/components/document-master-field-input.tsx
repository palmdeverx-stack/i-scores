'use client';

import type { ReactNode } from 'react';
import type { DocumentFieldOptionSource } from 'src/lib/document-fields';

import { useQuery } from '@tanstack/react-query';
import { Controller, useFormContext } from 'react-hook-form';

import TextField from '@mui/material/TextField';
import Autocomplete from '@mui/material/Autocomplete';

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
  children,
}: {
  name: string;
  id?: string;
  label: string;
  source?: DocumentFieldOptionSource;
  schoolId: string;
  disabled?: boolean;
  autoFocus?: boolean;
  children?: ReactNode;
}) {
  const { control } = useFormContext();
  const catalog = useDocumentMasterOptions(source, schoolId, disabled);
  if (!source || source === 'manual') return children;
  const values = [...new Set((catalog.data ?? []).map(({ name: option }) => option))];

  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState: { error } }) => {
        const selected = typeof field.value === 'string' ? field.value : '';
        return (
          <Autocomplete
            id={id}
            options={selected && !values.includes(selected) ? [selected, ...values] : values}
            value={selected || null}
            onChange={(_, value) => field.onChange(value ?? '')}
            onBlur={field.onBlur}
            disabled={disabled}
            loading={catalog.isFetching}
            loadingText="กำลังโหลดรายการ…"
            noOptionsText={schoolId ? 'ไม่พบรายการ' : 'เลือกข้อมูลได้เมื่อเปิดในโรงเรียน'}
            renderInput={(params) => (
              <TextField
                {...params}
                inputRef={field.ref}
                autoFocus={autoFocus}
                label={label}
                error={Boolean(error || catalog.isError)}
                helperText={
                  error?.message ?? (catalog.isError ? 'โหลดตัวเลือกไม่สำเร็จ' : undefined)
                }
              />
            )}
          />
        );
      }}
    />
  );
}
