'use client';

import type { DocumentDirectiveStep } from 'src/lib/document-directive-plan';

import dayjs from 'dayjs';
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
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';

import { readDocumentImageSource } from 'src/lib/document-image';
import { DOCUMENT_DIRECTIVE_TYPES_QUERY_KEY } from 'src/lib/document-directive-types';
import { readElectronicSignatureImage } from 'src/lib/document-electronic-signatures';
import {
  MAX_DOCUMENT_DIRECTIVE_STEPS,
  getDocumentDirectiveAssigneeIds,
  MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH,
  MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH,
} from 'src/lib/document-directive-plan';

import { Field } from 'src/components/hook-form';
import {
  RemixIcon,
  RiAddLine,
  RiCloseLine,
  RiMore2Line,
  RiPencilLine,
} from 'src/components/remix-icon';

import { SignaturePad } from 'src/sections/schedule-approvals/components/signature-pad';

import { useAuthContext } from 'src/auth/hooks';

import { listDocumentSigners, listDocumentDirectiveTypes } from '../document-actions';

type DirectiveType = Awaited<ReturnType<typeof listDocumentDirectiveTypes>>[number];

class ThaiSignatureDateAdapter extends AdapterDayjs {
  constructor(...args: ConstructorParameters<typeof AdapterDayjs>) {
    super(...args);

    const formatDate = this.formatByString;
    const parseDate = this.parse;
    this.formatByString = (value, format) =>
      formatDate(
        value,
        format.replace(/\[[^\]]*\]|YYYY/g, (token) =>
          token === 'YYYY' ? `[${value.year() + 543}]` : token
        )
      );
    this.parse = (value, format) => {
      const gregorianValue = format.includes('YYYY')
        ? value.replace(/\b\d{4}\b/, (year) =>
            Number(year) >= 2400 ? String(Number(year) - 543) : year
          )
        : value;
      return parseDate(gregorianValue, format);
    };
  }
}

export function DocumentDirectiveCard({
  schoolId,
  authorName,
  compact = false,
  disabled,
  steps,
  onChange,
  insertedIds,
  onRemoveBlock,
  onInsert,
}: {
  schoolId: string;
  authorName: string;
  compact?: boolean;
  disabled: boolean;
  steps: DocumentDirectiveStep[];
  insertedIds: string[];
  onRemoveBlock: (id: string) => boolean;
  onChange: (steps: DocumentDirectiveStep[]) => void;
  onInsert: (value: {
    id: string;
    name: string;
    assignee: string;
    details?: string;
    addressee?: string;
    signedByName?: string;
    signatureDate?: string;
    signatureImage?: string;
  }) => boolean;
}) {
  const { user } = useAuthContext();
  const [editing, setEditing] = useState<{ step?: DocumentDirectiveStep } | null>(null);
  const [signingStepId, setSigningStepId] = useState<string | null>(null);
  const [signatureImage, setSignatureImage] = useState('');
  const [signatureDate, setSignatureDate] = useState<dayjs.Dayjs | null>(null);
  const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const picker = useForm<{
    directiveType: DirectiveType | null;
    assigneeIds: string[];
    details: string;
    addressee: string;
  }>({
    defaultValues: { directiveType: null, assigneeIds: [], details: '', addressee: '' },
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
  const signingPerson = peopleById.get(user?.id ?? '');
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
      details: step?.details ?? '',
      addressee: step?.addressee ?? '',
    });
    setEditing({ step });
  }

  function writeBlock(step: DocumentDirectiveStep) {
    return onInsert({
      id: step.id,
      name:
        types.data?.find(({ id }) => id === step.directiveTypeId)?.name ||
        step.label ||
        'เกษียนหนังสือ',
      assignee: getDocumentDirectiveAssigneeIds(step)
        .map((id) => peopleById.get(id)?.name ?? 'ผู้รับผิดชอบเดิม')
        .join(', '),
      details: step.details,
      addressee: step.addressee,
      signedByName: step.signedByName,
      signatureDate: step.signatureDate,
      signatureImage: step.signatureImage,
    });
  }

  function removeAssignee(step: DocumentDirectiveStep, id: string) {
    const remaining = getDocumentDirectiveAssigneeIds(step).filter(
      (assigneeId) => assigneeId !== id
    );
    const first = remaining[0];
    if (disabled || !first) return;
    const updated = { ...step, assigneeId: first, assigneeIds: remaining };
    if (insertedIds.includes(step.id) && !writeBlock(updated)) return;
    onChange(steps.map((item) => (item.id === step.id ? updated : item)));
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
      details: picker.getValues('details').trim() || undefined,
      addressee: picker.getValues('addressee').trim() || undefined,
      signedByName: existing?.signedByName,
      signatureDate: existing?.signatureDate,
      signatureImage: existing?.signatureImage,
      role: existing?.role ?? '',
    };
    if (insertedIds.includes(step.id) && !writeBlock(step)) return;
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
          <Typography variant="subtitle1">การเกษียนหนังสือ</Typography>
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
              {step.addressee && (
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  เรียน {step.addressee}
                </Typography>
              )}
              {step.details && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {step.details}
                </Typography>
              )}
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
                      {!disabled && ids.length > 1 && (
                        <IconButton
                          type="button"
                          size="small"
                          aria-label={`นำ ${names[personIndex]} ออกจากรายการ`}
                          onClick={() => removeAssignee(step, id)}
                        >
                          <RiCloseLine size={16} />
                        </IconButton>
                      )}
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
                  disabled={disabled || !authorName.trim() || Boolean(step.signatureImage)}
                  onClick={() => {
                    setMenu(null);
                    setSignatureImage('');
                    setSignatureDate(
                      dayjs(new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10))
                    );
                    setSigningStepId(step.id);
                  }}
                >
                  <ListItemIcon>
                    <RiPencilLine size={18} />
                  </ListItemIcon>
                  ลงชื่อกำกับการเกษียน
                </MenuItem>
                <MenuItem
                  disabled={
                    disabled ||
                    !ids.length ||
                    !step.directiveTypeId ||
                    insertedIds.includes(step.id)
                  }
                  onClick={() => {
                    setMenu(null);
                    writeBlock(step);
                  }}
                >
                  <ListItemIcon>
                    <RiAddLine size={18} />
                  </ListItemIcon>
                  {insertedIds.includes(step.id) ? 'แทรกในหนังสือแล้ว' : 'แทรกในหนังสือ'}
                </MenuItem>
                <MenuItem
                  sx={{ color: 'error.main' }}
                  onClick={() => {
                    setMenu(null);
                    if (onRemoveBlock(step.id)) onChange(steps.filter(({ id }) => id !== step.id));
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
        open={signingStepId !== null}
        onClose={() => setSigningStepId(null)}
        aria-labelledby="document-directive-signature-title"
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle id="document-directive-signature-title">ลงชื่อกำกับการเกษียน</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Avatar src={signingPerson?.avatarUrl ?? user?.avatar_url ?? user?.photoURL} alt="" />
              <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography variant="subtitle2">{authorName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {signingPerson?.position || 'ไม่ระบุตำแหน่ง'}
                </Typography>
              </Box>
            </Stack>
            <SignaturePad
              value={signatureImage}
              onChange={setSignatureImage}
              disabled={disabled}
              showInkControls
            />
            <LocalizationProvider dateAdapter={ThaiSignatureDateAdapter} adapterLocale="th">
              <DatePicker
                label="วันที่ลงนาม (พ.ศ.)"
                format="D MMMM YYYY"
                value={signatureDate}
                onChange={setSignatureDate}
                disabled={disabled}
                slotProps={{ textField: { required: true, fullWidth: true } }}
              />
            </LocalizationProvider>
            {signatureImage &&
              !(
                readElectronicSignatureImage(signatureImage) &&
                readDocumentImageSource(signatureImage)
              ) && (
                <Typography role="alert" color="error" variant="body2">
                  บันทึกลายเซ็นนี้ไม่ได้ กรุณาล้างแล้วลองวาดใหม่
                </Typography>
              )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={() => setSigningStepId(null)}>
            ยกเลิก
          </Button>
          <Button
            type="button"
            variant="contained"
            disabled={
              disabled ||
              !signatureDate?.isValid() ||
              !(
                readElectronicSignatureImage(signatureImage) &&
                readDocumentImageSource(signatureImage)
              )
            }
            onClick={() => {
              const image = readElectronicSignatureImage(signatureImage);
              const signedByName = authorName.trim().slice(0, 200);
              const step = steps.find((item) => item.id === signingStepId);
              if (
                disabled ||
                !image ||
                !readDocumentImageSource(image) ||
                !signedByName ||
                !step ||
                !signatureDate?.isValid()
              )
                return;
              const updated = {
                ...step,
                signedByName,
                signatureImage: image,
                signatureDate: signatureDate.format('YYYY-MM-DD'),
              };
              if (!writeBlock(updated)) return;
              onChange(steps.map((item) => (item.id === step.id ? updated : item)));
              setSigningStepId(null);
            }}
          >
            ยืนยันลงนาม
          </Button>
        </DialogActions>
      </Dialog>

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
          <Stack spacing={2} py={2}>
            <FormProvider {...picker}>
              <Field.Text
                name="addressee"
                label="เรียน / เสนอถึง"
                disabled={disabled}
                slotProps={{ htmlInput: { maxLength: MAX_DOCUMENT_DIRECTIVE_ADDRESSEE_LENGTH } }}
              />
              <Field.Autocomplete
                fullWidth
                required
                name="directiveType"
                label="เกษียน / สั่งการ"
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
              <Field.Text
                name="details"
                label="รายละเอียด"
                multiline
                minRows={3}
                disabled={disabled}
                slotProps={{ htmlInput: { maxLength: MAX_DOCUMENT_DIRECTIVE_DETAILS_LENGTH } }}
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
