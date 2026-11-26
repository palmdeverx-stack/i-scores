'use client';

import type { FormEvent } from 'react';
import type { Theme, SxProps } from '@mui/material/styles';
import type { DocumentContent } from '../document-content';
import type { UserDocumentStatus } from '../document-actions';

import { useQuery } from '@tanstack/react-query';
import { useWatch, useFormContext } from 'react-hook-form';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemText from '@mui/material/ListItemText';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import { allowsExternalOrganizations } from 'src/lib/document-types';
import { DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY } from 'src/lib/document-contact-groups';

import { Field } from 'src/components/hook-form';

import { listDocumentContactGroupOptions } from 'src/sections/document-master/document-contact-group-actions';

import { EXTERNAL_DOCUMENT_TYPES } from '../document-catalog';
import { useDocumentNumberPermission } from '../use-document-number-permission';
import { getDocumentIssueStatus, DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';
import { INCOMING_URGENCY, INCOMING_CONFIDENTIALITY } from '../incoming-registration-schema';
import { listDocumentTypeOptions, listExternalOrganizationOptions } from '../document-actions';

const externalTypeNames = new Set<string>(Object.values(EXTERNAL_DOCUMENT_TYPES));
const radioOptionsSx: SxProps<Theme> = {
  display: 'grid',
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(4, minmax(0, 1fr))' },
  gap: 1,
  '& .MuiFormControlLabel-root': {
    m: 0,
    px: 0.75,
    minHeight: 44,
    border: 1,
    borderColor: 'divider',
    borderRadius: 1,
    bgcolor: 'background.paper',
    '&:hover:not(.Mui-disabled)': { bgcolor: 'action.hover' },
    '&:has(.Mui-checked)': {
      bgcolor: 'action.selected',
      borderColor: 'primary.main',
    },
    '&:has(.Mui-focusVisible)': {
      outline: '2px solid',
      outlineColor: 'primary.main',
      outlineOffset: 2,
    },
  },
  '& .MuiFormControlLabel-label': { typography: 'body2' },
  '& .MuiRadio-root': { p: 0.75 },
};

export function DocumentDetailsDialog({
  open,
  schoolId,
  documentStatus,
  onClose,
  onCancel,
  readOnly,
  saving,
  memo,
  showPurpose = false,
}: {
  open: boolean;
  schoolId: string;
  documentStatus?: UserDocumentStatus;
  onClose: () => void;
  onCancel: () => void;
  readOnly: boolean;
  saving: boolean;
  memo: boolean;
  showPurpose?: boolean;
}) {
  const { control, setValue, trigger } = useFormContext<{
    title: string;
    purpose: string;
    issueNumber: boolean;
    content: DocumentContent;
  }>();
  const numberingPermission = useDocumentNumberPermission();
  const documentNumber = useWatch({ control, name: 'content.documentNumber' });
  const issueNumber = useWatch({ control, name: 'issueNumber' });
  const issueStatus = getDocumentIssueStatus(documentNumber, documentStatus, issueNumber);
  const externalOrganizationId = useWatch({ control, name: 'content.externalOrganizationId' });
  const externalOrganizationName = useWatch({ control, name: 'content.externalOrganizationName' });

  const contactGroups = useQuery({
    queryKey: [...DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY, schoolId],
    queryFn: ({ signal }) => listDocumentContactGroupOptions(signal),
    enabled: open && !readOnly,
  });

  const documentTypeId = useWatch({ control, name: 'content.documentTypeId' }) ?? '';
  const documentTypeName = useWatch({ control, name: 'content.documentTypeName' });
  const types = useQuery({
    queryKey: ['document-type-options', schoolId, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    staleTime: 0,
    enabled: open,
  });
  const selectedType = types.data?.find((item) => item.id === documentTypeId);
  const selectedTypeName = selectedType?.name || documentTypeName || 'ประเภทเอกสารเดิม';
  const options = (types.data ?? []).filter((item) => !externalTypeNames.has(item.name.trim()));
  const selectedTypeUnavailable =
    documentTypeId && !options.some((item) => item.id === documentTypeId);

  const sourceRule = selectedType?.source_rule;
  const canSelectExternalOrganization = allowsExternalOrganizations(sourceRule);
  const organizations = useQuery({
    queryKey: ['external-organization-options', schoolId],
    queryFn: listExternalOrganizationOptions,
    staleTime: 0,
    enabled: open && canSelectExternalOrganization,
  });
  const organizationOptions = organizations.data ?? [];
  const selectedOrganizationUnavailable =
    externalOrganizationId &&
    !organizationOptions.some((item) => item.id === externalOrganizationId);

  function changeExternalOrganization(id: string, name: string, rule?: string) {
    const nextSource = id || rule === 'external' ? 'external' : 'internal';
    setValue('content.externalOrganizationId', id, { shouldDirty: true, shouldValidate: true });
    setValue('content.externalOrganizationName', name, { shouldDirty: true });
    setValue('content.source', nextSource, { shouldDirty: true });
    if (nextSource === 'internal') {
      setValue('content.organizationLogoUrl', '', { shouldDirty: true, shouldValidate: true });
    }
  }

  async function finishDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving) return;

    if (
      readOnly ||
      (await trigger(
        [
          'title',
          ...(showPurpose ? (['purpose'] as const) : []),
          'content.documentTypeId',
          'content.documentDate',
          'content.subject',
          'content.urgencyLevel',
          'content.confidentialityLevel',
          'content.recipient',
          ...(memo ? (['content.department'] as const) : []),
          ...(canSelectExternalOrganization ? (['content.externalOrganizationId'] as const) : []),
        ],
        { shouldFocus: true }
      ))
    ) {
      onClose();
    }
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : readOnly ? onClose : onCancel}
      aria-labelledby="document-details-dialog-title"
      fullWidth
      maxWidth={false}
      slotProps={{
        paper: {
          sx: {
            m: { xs: 1, sm: 3 },
            width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 48px)' },
            maxWidth: 760,
            maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 48px)' },
          },
        },
      }}
    >
      <DialogTitle id="document-details-dialog-title" sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
        ข้อมูลเอกสาร
      </DialogTitle>
      <Box
        component="form"
        noValidate
        onSubmit={finishDetails}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
      >
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: { xs: 2, sm: 2.5 } }}>
          <Box
            component="fieldset"
            disabled={readOnly || saving}
            sx={{
              m: 0,
              p: 0,
              border: 0,
              minWidth: 0,
              display: 'grid',
              columnGap: 2,
              rowGap: 2,
              alignItems: 'start',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
            }}
          >
            <Field.Text
              name="title"
              label="ชื่อเอกสารของฉัน"
              autoFocus={!readOnly}
              required
              sx={{ gridColumn: '1 / -1' }}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
            {showPurpose && (
              <Field.Text
                name="purpose"
                label="รายละเอียดเอกสาร"
                multiline
                minRows={2}
                sx={{ gridColumn: '1 / -1' }}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            )}
            <Field.Select
              name="content.documentTypeId"
              label="ประเภทเอกสาร"
              disabled={readOnly || saving || types.isPending || types.isError}
              helperText={
                types.isPending
                  ? 'กำลังโหลดประเภทเอกสาร…'
                  : types.isError
                    ? 'โหลดประเภทเอกสารไม่สำเร็จ'
                    : options.length === 0
                      ? 'ยังไม่มีประเภทเอกสารที่เปิดใช้งาน'
                      : undefined
              }
              slotProps={{
                select: {
                  renderValue: () => selectedTypeName,
                },
              }}
              onValueChange={(id) => {
                const type = options.find((item) => item.id === id);
                setValue('content.documentTypeName', type?.name ?? '', { shouldDirty: true });
                if (allowsExternalOrganizations(type?.source_rule)) {
                  changeExternalOrganization(
                    externalOrganizationId ?? '',
                    externalOrganizationName ?? '',
                    type?.source_rule
                  );
                } else {
                  changeExternalOrganization('', '');
                }
              }}
            >
              <MenuItem value="">ไม่ระบุประเภท</MenuItem>
              {selectedTypeUnavailable && (
                <MenuItem
                  value={documentTypeId}
                  disabled
                  sx={
                    externalTypeNames.has(selectedTypeName.trim()) ? { display: 'none' } : undefined
                  }
                >
                  {selectedTypeName}
                </MenuItem>
              )}
              {options.map(({ id, name, description }) => (
                <MenuItem key={id} value={id} sx={{ whiteSpace: 'normal' }}>
                  <ListItemText
                    primary={name}
                    secondary={description?.trim() || undefined}
                    slotProps={{
                      secondary: {
                        variant: 'caption',
                        color: 'text.secondary',
                        sx: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
                      },
                    }}
                  />
                </MenuItem>
              ))}
            </Field.Select>
            <Field.DatePicker
              name="content.documentDate"
              label="วันที่เอกสาร"
              format="DD/MM/YYYY"
              disabled={readOnly || saving}
              onChange={(value) =>
                setValue('content.documentDate', value ? value.format('YYYY-MM-DD') : '', {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              slotProps={{ textField: { fullWidth: true } }}
            />
            <Box
              sx={{
                gridColumn: '1 / -1',
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
                alignItems: 'start',
                columnGap: 2,
                rowGap: 0.5,
              }}
            >
              <Field.Text
                name="content.documentNumber"
                label="เลขที่เอกสาร"
                disabled
                helperText={
                  !readOnly &&
                  !documentNumber &&
                  numberingPermission.isSuccess &&
                  !numberingPermission.data
                    ? 'ยังไม่ได้ออกเลข · ติดต่อผู้ดูแลเพื่อขอสิทธิ์ออกเลข'
                    : DOCUMENT_ISSUE_STATUSES[issueStatus]
                }
                slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }}
              />
              {!readOnly && !documentNumber && numberingPermission.data === true && (
                <Field.Switch
                  name="issueNumber"
                  label="รันเลขที่เอกสารเมื่อบันทึก"
                  disabled={saving}
                  slotProps={{ wrapper: { sx: { m: 0, minHeight: 56 } } }}
                />
              )}
            </Box>
            <Field.Text name="content.subject" label="เรื่อง" sx={{ gridColumn: '1 / -1' }} />
            <Field.Autocomplete
              name="content.recipient"
              label="เรียน / ผู้รับ"
              freeSoloText
              forcePopupIcon
              disabled={readOnly || saving}
              loading={contactGroups.isPending}
              loadingText="กำลังโหลดกลุ่มรายชื่อ…"
              options={contactGroups.data ?? []}
              sx={{ gridColumn: '1 / -1' }}
            />
            <Box
              sx={{
                gridColumn: '1 / -1',
                display: 'grid',
                gap: 2,
                p: { xs: 1.5, sm: 2 },
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                bgcolor: 'background.neutral',
              }}
            >
              <Field.RadioGroup
                name="content.urgencyLevel"
                label="ชั้นความเร็ว"
                sx={radioOptionsSx}
                options={Object.entries(INCOMING_URGENCY).map(([value, label]) => ({
                  value,
                  label,
                }))}
                slotProps={{
                  wrapper: { disabled: readOnly || saving },
                  formLabel: { sx: { typography: 'subtitle2', color: 'text.primary' } },
                  radio: { size: 'small' },
                }}
              />
              <Field.RadioGroup
                name="content.confidentialityLevel"
                label="ชั้นความลับ"
                sx={radioOptionsSx}
                options={Object.entries(INCOMING_CONFIDENTIALITY).map(([value, label]) => ({
                  value,
                  label,
                }))}
                slotProps={{
                  wrapper: { disabled: readOnly || saving },
                  formLabel: { sx: { typography: 'subtitle2', color: 'text.primary' } },
                  radio: { size: 'small' },
                }}
              />
            </Box>
            {canSelectExternalOrganization && (
              <Field.Select
                name="content.externalOrganizationId"
                label="หน่วยงานภายนอก"
                disabled={readOnly || saving || organizations.isPending || organizations.isError}
                slotProps={{
                  inputLabel: { shrink: true },
                  select: {
                    displayEmpty: true,
                    renderValue: (id) => {
                      if (id) {
                        return (
                          organizationOptions.find((item) => item.id === id)?.name ??
                          (externalOrganizationName || 'หน่วยงานภายนอกเดิม')
                        );
                      }
                      if (organizations.isPending) return 'กำลังโหลดหน่วยงานภายนอก…';
                      if (organizations.isError) return 'โหลดหน่วยงานภายนอกไม่สำเร็จ';
                      return organizationOptions.length
                        ? 'เลือกหน่วยงานภายนอก'
                        : 'ยังไม่มีหน่วยงานภายนอกที่เปิดใช้งาน';
                    },
                  },
                }}
                sx={{ gridColumn: '1 / -1' }}
                onChange={(event) => {
                  const id = event.target.value;
                  changeExternalOrganization(
                    id,
                    organizationOptions.find((item) => item.id === id)?.name ?? '',
                    sourceRule
                  );
                }}
              >
                <MenuItem value="">ไม่ระบุหน่วยงานภายนอก</MenuItem>
                {selectedOrganizationUnavailable && (
                  <MenuItem value={externalOrganizationId} disabled>
                    {externalOrganizationName || 'หน่วยงานภายนอกเดิม'}
                  </MenuItem>
                )}
                {organizationOptions.map(({ id, name }) => (
                  <MenuItem key={id} value={id}>
                    {name}
                  </MenuItem>
                ))}
              </Field.Select>
            )}
            {memo && (
              <Field.Text
                name="content.department"
                label="ส่วนราชการ / หน่วยงาน"
                sx={{ gridColumn: '1 / -1' }}
              />
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 2, flexShrink: 0 }}>
          {!readOnly && (
            <Button
              type="button"
              variant="outlined"
              color="inherit"
              size="large"
              sx={{ minWidth: 88 }}
              onClick={onCancel}
              disabled={saving}
            >
              ยกเลิก
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            size="large"
            color={readOnly ? 'inherit' : 'primary'}
            sx={{ minWidth: 88 }}
            disabled={saving}
            loading={saving}
          >
            {readOnly ? 'ปิด' : 'บันทึก'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
