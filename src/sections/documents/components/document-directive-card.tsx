'use client';

import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';

import { Field } from 'src/components/hook-form';

import { listDocumentDirectiveTypes } from '../document-actions';

export function DocumentDirectiveCard({
  schoolId,
  disabled,
  onInsert,
}: {
  schoolId: string;
  disabled: boolean;
  onInsert: (name: string) => void;
}) {
  type DirectiveType = Awaited<ReturnType<typeof listDocumentDirectiveTypes>>[number];
  const picker = useForm<{ directiveType: DirectiveType | null }>({
    defaultValues: { directiveType: null },
  });
  const directiveType = useWatch({ control: picker.control, name: 'directiveType' });
  const types = useQuery({
    queryKey: [DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY, schoolId, 'options'],
    queryFn: ({ signal }) => listDocumentDirectiveTypes(signal),
  });
  const selectedType = types.data?.find(({ id }) => id === directiveType?.id);

  return (
    <Card variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Typography component="h2" variant="h6">
          การเกษียนหนังสือ
        </Typography>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <FormProvider {...picker}>
            <Field.Autocomplete
              fullWidth
              name="directiveType"
              label="ประเภทการเกษียน"
              size="medium"
              options={types.data ?? []}
              loading={types.isPending}
              loadingText="กำลังโหลดประเภทการเกษียน…"
              noOptionsText="ไม่พบประเภทการเกษียน"
              disabled={disabled || types.isError}
            />
          </FormProvider>
          <Button
            type="button"
            size="xLarge"
            variant="outlined"
            disabled={disabled || types.isError || !selectedType}
            sx={{ flexShrink: 0, alignSelf: { sm: 'flex-start' } }}
            onClick={() => {
              if (selectedType) onInsert(selectedType.name);
            }}
          >
            แทรกในหนังสือ
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}
