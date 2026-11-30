'use client';

import type { DocumentSigner } from '../document-actions';
import type { DocumentContent } from '../document-content';

import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { Field } from 'src/components/hook-form';

type Signer = NonNullable<DocumentContent['signers']>[number];
type RoleOption = { code: string; name: string };

function createSignerSchema(roles: readonly RoleOption[], originalRole?: string) {
  return z.object({
    person: z
      .object({
        id: z.union([z.uuid(), z.literal('')]),
        name: z.string().trim().min(1, 'กรุณาเลือกชื่อผู้ลงนาม').max(200),
        position: z.string().trim().max(200),
      })
      .nullable()
      .transform((person, context) => {
        if (person) return person;
        context.addIssue({ code: 'custom', message: 'กรุณาเลือกชื่อผู้ลงนาม' });
        return z.NEVER;
      }),
    role: z
      .string()
      .min(1, 'กรุณาเลือกหน้าที่ในการลงนาม')
      .regex(/^$|^[A-Z][A-Z0-9_]{0,39}$/, 'รหัสหน้าที่ในการลงนามไม่ถูกต้อง')
      .refine((role) => !role || role === originalRole || roles.some(({ code }) => code === role), {
        message: 'กรุณาเลือกหน้าที่ในการลงนามที่เปิดใช้งาน',
      }),
  });
}

type Schema = ReturnType<typeof createSignerSchema>;

export function DocumentSignerDialog({
  initialValue,
  people,
  roles,
  loadingPeople,
  loadingRoles,
  peopleError,
  rolesError,
  disabled,
  canInsertBlock,
  insertOnSave = false,
  onClose,
  onSave,
}: {
  initialValue?: Signer;
  people: readonly DocumentSigner[];
  roles: readonly RoleOption[];
  loadingPeople: boolean;
  loadingRoles: boolean;
  peopleError: boolean;
  rolesError: boolean;
  disabled: boolean;
  canInsertBlock: boolean;
  insertOnSave?: boolean;
  onClose: () => void;
  onSave: (signer: Signer, insertBlock: boolean) => void;
}) {
  const originalPerson = initialValue?.name
    ? { id: initialValue.personId ?? '', name: initialValue.name, position: initialValue.position }
    : null;
  const unavailablePerson =
    originalPerson && !people.some(({ id }) => id === originalPerson.id) ? originalPerson : null;
  const originalRole = initialValue?.role ?? '';
  const methods = useForm<z.input<Schema>, unknown, z.output<Schema>>({
    resolver: zodResolver(createSignerSchema(roles, originalRole)),
    defaultValues: { person: originalPerson, role: originalRole },
  });
  const person = useWatch({ control: methods.control, name: 'person' });

  const submit = (insertBlock: boolean) =>
    methods.handleSubmit(({ person: selected, role }) => {
      if (disabled || (insertBlock && (!canInsertBlock || !selected.id))) return;
      onSave(
        {
          personId: selected.id || undefined,
          name: selected.name,
          position: selected.position,
          role,
        },
        insertBlock
      );
    });

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={onClose}
      aria-labelledby="document-signer-dialog-title"
    >
      <FormProvider {...methods}>
        <Box
          component="form"
          noValidate
          onSubmit={(event) => {
            event.stopPropagation();
            void submit(insertOnSave)(event);
          }}
        >
          <DialogTitle id="document-signer-dialog-title">
            {initialValue ? 'แก้ไขผู้ลงนาม' : 'เพิ่มผู้ลงนาม'}
          </DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2} pt={1}>
              <Field.Autocomplete
                name="person"
                label="ชื่อผู้ลงนาม"
                required
                fullWidth
                options={unavailablePerson ? [unavailablePerson, ...people] : people}
                getOptionDisabled={(option) => option.id === unavailablePerson?.id}
                loading={loadingPeople}
                loadingText="กำลังโหลดรายชื่อบุคลากร…"
                noOptionsText="ไม่พบรายชื่อบุคลากร"
                disabled={disabled}
                helperText={peopleError ? 'โหลดรายชื่อบุคลากรไม่สำเร็จ' : person?.position}
                optionProps={{
                  renderText: ({ option }) => (
                    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <Typography variant="body2">{option.name}</Typography>
                      {option.position && (
                        <Typography variant="caption" color="text.secondary">
                          {option.position}
                        </Typography>
                      )}
                    </Box>
                  ),
                }}
              />
              <Field.Select
                name="role"
                label="หน้าที่ในการลงนาม"
                required
                disabled={disabled || !person || loadingRoles || rolesError}
                helperText={rolesError ? 'โหลดหน้าที่ในการลงนามไม่สำเร็จ' : undefined}
              >
                <MenuItem value="" disabled>
                  เลือกหน้าที่ในการลงนาม
                </MenuItem>
                {originalRole && !roles.some(({ code }) => code === originalRole) && (
                  <MenuItem value={originalRole} disabled>
                    {originalRole}
                  </MenuItem>
                )}
                {roles.map(({ code, name }) => (
                  <MenuItem key={code} value={code}>
                    {name}
                  </MenuItem>
                ))}
              </Field.Select>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button type="button" color="inherit" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={disabled || (insertOnSave && !person?.id)}
            >
              {insertOnSave
                ? 'บันทึกและแทรกบล็อกลงหนังสือ'
                : initialValue
                  ? 'บันทึก'
                  : 'เพิ่มผู้ลงนาม'}
            </Button>
            {canInsertBlock && !insertOnSave && (
              <Button
                type="button"
                variant="outlined"
                disabled={disabled || !person?.id}
                onClick={() => void submit(true)()}
              >
                บันทึกและแทรกบล็อกลงหนังสือ
              </Button>
            )}
          </DialogActions>
        </Box>
      </FormProvider>
    </Dialog>
  );
}
