'use client';

import type { DocumentDirectiveStep } from 'src/lib/document-directive-plan';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch, FormProvider } from 'react-hook-form';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';
import {
  MAX_DOCUMENT_DIRECTIVE_STEPS,
  getDocumentDirectiveAssigneeIds,
} from 'src/lib/document-directive-plan';

import { Field } from 'src/components/hook-form';
import {
  RemixIcon,
  RiAddLine,
  RiCloseLine,
  RiMore2Line,
  RiPencilLine,
} from 'src/components/remix-icon';

import { listDocumentSigners, listDocumentDirectiveTypes } from '../document-actions';

type DirectiveType = Awaited<ReturnType<typeof listDocumentDirectiveTypes>>[number];

export function DocumentDirectiveCard({
  schoolId,
  compact = false,
  disabled,
  steps,
  onChange,
  onInsert,
}: {
  schoolId: string;
  compact?: boolean;
  disabled: boolean;
  steps: DocumentDirectiveStep[];
  onChange: (steps: DocumentDirectiveStep[]) => void;
  onInsert: (name: string, assignee: string) => void;
}) {
  const [editing, setEditing] = useState<{ step?: DocumentDirectiveStep } | null>(null);
  const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const picker = useForm<{
    directiveType: DirectiveType | null;
    assigneeIds: string[];
  }>({
    defaultValues: { directiveType: null, assigneeIds: [] },
  });
  const [directiveType, assigneeIds] = useWatch({
    control: picker.control,
    name: ['directiveType', 'assigneeIds'],
  });
  const types = useQuery({
    queryKey: [DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY, schoolId, 'options'],
    queryFn: ({ signal }) => listDocumentDirectiveTypes(signal),
  });
  const people = useQuery({
    queryKey: ['document-directive-assignees', schoolId],
    queryFn: ({ signal }) => listDocumentSigners(signal, { forWork: true }),
  });
  const selectedType = types.data?.find(({ id }) => id === directiveType?.id);
  const peopleById = new Map(people.data?.map((person) => [person.id, person]));
  const assigneeOptions = [
    ...(people.data ?? []),
    ...getDocumentDirectiveAssigneeIds(editing?.step)
      .filter((id) => !peopleById.has(id))
      .map((id) => ({ id, name: 'ผู้รับผิดชอบเดิม' })),
  ];

  function openDialog(step?: DocumentDirectiveStep) {
    picker.reset({
      directiveType: types.data?.find(({ id }) => id === step?.directiveTypeId) ?? null,
      assigneeIds: getDocumentDirectiveAssigneeIds(step),
    });
    setEditing({ step });
  }

  function removeAssignee(step: DocumentDirectiveStep, id: string) {
    const remaining = getDocumentDirectiveAssigneeIds(step).filter(
      (assigneeId) => assigneeId !== id
    );
    onChange(
      steps.map((item) =>
        item.id === step.id
          ? {
              ...item,
              assigneeId: remaining[0] ?? '',
              assigneeIds: remaining.length ? remaining : undefined,
            }
          : item
      )
    );
  }

  function save() {
    if (!editing || !selectedType || !assigneeIds.length || disabled) return;
    const existing = editing.step;
    const step: DocumentDirectiveStep = {
      id: existing?.id ?? crypto.randomUUID(),
      label:
        existing?.directiveTypeId === selectedType.id && existing.label
          ? existing.label
          : selectedType.name.slice(0, 120),
      directiveTypeId: selectedType.id,
      assigneeId: assigneeIds[0],
      assigneeIds,
      role: existing?.role ?? '',
    };
    onChange(
      existing ? steps.map((item) => (item.id === existing.id ? step : item)) : [...steps, step]
    );
    setEditing(null);
  }

  return (
    <Card variant="outlined" sx={{ p: compact ? 2 : { xs: 2, sm: 3 } }}>
      <Stack spacing={1.5}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            flexWrap: 'wrap',
          }}
        >
          <Typography component="h2" variant="h6">
            การเกษียนหนังสือ
          </Typography>
          <Button
            type="button"
            size="small"
            startIcon={<RiAddLine size={18} />}
            aria-haspopup="dialog"
            disabled={disabled || steps.length >= MAX_DOCUMENT_DIRECTIVE_STEPS}
            onClick={() => openDialog()}
          >
            เพิ่ม
          </Button>
        </Box>

        {steps.map((step, index) => {
          const name =
            types.data?.find(({ id }) => id === step.directiveTypeId)?.name ||
            step.label ||
            `ขั้นที่ ${index + 1}`;
          const ids = getDocumentDirectiveAssigneeIds(step);
          const names = ids.map((id) => peopleById.get(id)?.name ?? 'ผู้รับผิดชอบเดิม');
          const menuOpen = menu?.id === step.id;
          return (
            <Box
              key={step.id}
              sx={{
                minWidth: 0,
                p: 1,
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
                display: 'grid',
                gap: 0.75,
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                }}
              >
                <Typography variant="subtitle2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {name}
                </Typography>
                <IconButton
                  size="small"
                  type="button"
                  aria-label={`เมนูการเกษียนรายการที่ ${index + 1}`}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  disabled={disabled}
                  onClick={(event) => setMenu({ id: step.id, anchor: event.currentTarget })}
                >
                  <RiMore2Line size={18} />
                </IconButton>
              </Box>
              {ids.length ? (
                <Box
                  component="ul"
                  sx={{ display: 'grid', gap: 0.5, m: 0, p: 0, listStyle: 'none' }}
                >
                  {ids.map((id, personIndex) => (
                    <Box
                      key={id}
                      component="li"
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}
                    >
                      <Avatar
                        src={peopleById.get(id)?.avatarUrl || undefined}
                        alt=""
                        aria-hidden
                        slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
                        sx={{
                          width: 22,
                          height: 22,
                          '& .MuiAvatar-fallback': { width: 14, height: 14 },
                        }}
                      />
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                      >
                        {names[personIndex]}
                      </Typography>
                      <IconButton
                        type="button"
                        size="small"
                        aria-label={`นำ ${names[personIndex]} ออกจากรายการ`}
                        disabled={disabled}
                        onClick={() => removeAssignee(step, id)}
                      >
                        <RiCloseLine size={16} />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  ยังไม่ได้ระบุผู้รับผิดชอบ
                </Typography>
              )}
              <Menu
                anchorEl={menuOpen ? menu.anchor : null}
                open={menuOpen}
                onClose={() => setMenu(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              >
                <MenuItem
                  onClick={() => {
                    setMenu(null);
                    openDialog(step);
                  }}
                >
                  <ListItemIcon>
                    <RiPencilLine size={18} />
                  </ListItemIcon>
                  แก้ไขการเกษียน
                </MenuItem>
                <MenuItem
                  disabled={
                    !ids.length || ids.some((id) => !peopleById.has(id)) || !step.directiveTypeId
                  }
                  onClick={() => {
                    setMenu(null);
                    onInsert(name, names.join(', '));
                  }}
                >
                  <ListItemIcon>
                    <RiAddLine size={18} />
                  </ListItemIcon>
                  แทรกในหนังสือ
                </MenuItem>
                <MenuItem
                  sx={{ color: 'error.main' }}
                  onClick={() => {
                    setMenu(null);
                    onChange(steps.filter(({ id }) => id !== step.id));
                  }}
                >
                  <ListItemIcon sx={{ color: 'inherit' }}>
                    <RemixIcon icon="solar:trash-bin-trash-linear" width={18} />
                  </ListItemIcon>
                  ลบการเกษียน
                </MenuItem>
              </Menu>
            </Box>
          );
        })}
      </Stack>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        aria-labelledby="document-directive-dialog-title"
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle id="document-directive-dialog-title">
          {editing?.step ? 'แก้ไขการเกษียน' : 'เพิ่มการเกษียน'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <FormProvider {...picker}>
              <Field.Autocomplete
                fullWidth
                required
                name="directiveType"
                label="ประเภทการเกษียน / สั่งการ"
                options={types.data ?? []}
                loading={types.isPending}
                loadingText="กำลังโหลดประเภทการเกษียน…"
                noOptionsText="ไม่พบประเภทการเกษียน"
                disabled={disabled || types.isError}
                helperText={types.isError ? 'โหลดประเภทการเกษียนไม่สำเร็จ' : undefined}
              />
              <Field.Autocomplete
                fullWidth
                multiple
                required
                filterSelectedOptions
                tagsProps={{ limitTags: 2 }}
                name="assigneeIds"
                label="ผู้รับผิดชอบ"
                options={assigneeOptions}
                loading={people.isPending}
                loadingText="กำลังโหลดรายชื่อบุคลากร…"
                noOptionsText="ไม่พบรายชื่อบุคลากร"
                disabled={disabled || !selectedType || people.isError}
                helperText={people.isError ? 'โหลดรายชื่อบุคลากรไม่สำเร็จ' : undefined}
              />
            </FormProvider>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" color="inherit" onClick={() => setEditing(null)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="contained"
            disabled={disabled || !selectedType || !assigneeIds.length}
            onClick={save}
          >
            {editing?.step ? 'บันทึก' : 'เพิ่มการเกษียน'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
