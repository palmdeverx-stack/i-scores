'use client';

import type { FormEvent } from 'react';
import type { Theme, SxProps } from '@mui/material/styles';
import type { DocumentContent } from '../document-content';
import type { UserDocumentStatus } from '../document-actions';
import type { DocumentField, DocumentFieldKind } from 'src/lib/document-fields';

import { useId } from 'react';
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

import { DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY } from 'src/lib/document-contact-groups';
import { allowsExternalOrganizations, SYSTEM_TEMPLATE_DEFAULT_TYPE_NAMES } from 'src/lib/document-types';
import {
  isCustomDocumentField,
  getDocumentFieldPrompt,
  isDocumentOrderIssuerField,
  getDocumentFieldPresentation,
} from 'src/lib/document-fields';

import { Field } from 'src/components/hook-form';

import { listDocumentContactGroupOptions } from 'src/sections/document-master/document-contact-group-actions';

import { EXTERNAL_DOCUMENT_TYPES } from '../document-catalog';
import { DocumentCustomFieldInput } from './document-custom-field-input';
import { useDocumentNumberPermission } from '../use-document-number-permission';
import { getDocumentIssueStatus, DOCUMENT_ISSUE_STATUSES } from '../document-issue-status';
import { INCOMING_URGENCY, INCOMING_CONFIDENTIALITY } from '../incoming-registration-schema';
import { listDocumentTypeOptions, listExternalOrganizationOptions } from '../document-actions';
import { DocumentMasterFieldInput, useDocumentMasterOptions } from './document-master-field-input';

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
  onChooseNumber,
  readOnly,
  saving,
  memo,
  showPurpose = false,
  templateMode = false,
  systemTemplateEditor = false,
  slugLocked = false,
  showHeadingFields = true,
  focusedHeadingKey,
  managedFields = [],
  existingHeadingKeys = [],
}: {
  open: boolean;
  schoolId: string;
  documentStatus?: UserDocumentStatus;
  onClose: () => void;
  onCancel: () => void;
  onChooseNumber: () => void;
  readOnly: boolean;
  saving: boolean;
  memo: boolean;
  showPurpose?: boolean;
  templateMode?: boolean;
  systemTemplateEditor?: boolean;
  slugLocked?: boolean;
  showHeadingFields?: boolean;
  focusedHeadingKey?: string;
  managedFields?: Pick<
    DocumentField,
    'key' | 'label' | 'kind' | 'prompt' | 'presentation' | 'optionSource' | 'dateDisplay'
  >[];
  existingHeadingKeys?: string[];
}) {
  const headingId = useId();
  const fieldId = (key: string) => `${headingId}-${key}`;
  const { control, setValue, trigger } = useFormContext<{
    title: string;
    purpose: string;
    templateUrlSlug?: string;
    issueNumber: boolean;
    issueDepartmentId?: string;
    content: DocumentContent;
  }>();
  const visibleManagedFields = managedFields.filter(
    (field) =>
      getDocumentFieldPresentation(field) !== 'dialog' ||
      (readOnly &&
        focusedHeadingKey === (isCustomDocumentField(field.kind) ? field.key : field.kind))
  );
  const customFields = [
    ...new Map(
      visibleManagedFields
        .filter(({ kind }) => isCustomDocumentField(kind))
        .map((field) => [field.key, field])
    ).values(),
  ];
  const fieldFor = (kind: DocumentFieldKind) =>
    visibleManagedFields.find((field) => field.kind === kind);
  function fieldLabel(kind: DocumentFieldKind, fallback: string) {
    const field = fieldFor(kind);
    return field ? getDocumentFieldPrompt(field) : fallback;
  }
  const hasField = (kind: DocumentFieldKind) =>
    Boolean(fieldFor(kind)) ||
    (!managedFields.some((field) => field.kind === kind) && existingHeadingKeys.includes(kind));
  const showNumber = !managedFields.length || hasField('number');
  const showRecipient = !managedFields.length || hasField('recipient');
  const showDepartment = managedFields.length ? hasField('department') : memo;
  const showPhone = managedFields.length ? hasField('phone') : memo;
  const numberingPermission = useDocumentNumberPermission();
  const documentNumber = useWatch({ control, name: 'content.documentNumber' });
  const departments = useDocumentMasterOptions('departments', schoolId, !open || templateMode);
  const departmentId = useWatch({ control, name: 'content.departmentId' }) ?? '';
  const issueDepartmentId = useWatch({ control, name: 'issueDepartmentId' });
  const issueNumber = useWatch({ control, name: 'issueNumber' });
  const issueStatus = getDocumentIssueStatus(documentNumber, documentStatus, issueNumber);
  const externalOrganizationId = useWatch({ control, name: 'content.externalOrganizationId' });
  const externalOrganizationName = useWatch({ control, name: 'content.externalOrganizationName' });

  const contactGroups = useQuery({
    queryKey: [...DOCUMENT_CONTACT_GROUP_OPTIONS_QUERY_KEY, schoolId],
    queryFn: ({ signal }) => listDocumentContactGroupOptions(signal),
    enabled: Boolean(open && !readOnly && schoolId),
  });

  const documentTypeId = useWatch({ control, name: 'content.documentTypeId' }) ?? '';
  const documentTypeName = useWatch({ control, name: 'content.documentTypeName' });
  const types = useQuery({
    queryKey: ['document-type-options', schoolId, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    staleTime: 0,
    enabled: open && !templateMode,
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
          ...(templateMode
            ? (['templateUrlSlug', 'content.documentNumber'] as const)
            : (['content.documentTypeId'] as const)),
          ...(systemTemplateEditor ? (['content.defaultDocumentTypeName'] as const) : []),
          'content.documentDate',
          'content.subject',
          'content.urgencyLevel',
          'content.confidentialityLevel',
          'content.recipient',
          'content.departmentId',
          'issueDepartmentId',
          'content.references',
          'content.documentFieldValues',
          ...(showDepartment ? (['content.department'] as const) : []),
          ...(showPhone ? (['content.departmentPhone'] as const) : []),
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
        transition: {
          onEntered: () => {
            if (!focusedHeadingKey) return;
            const target = document.getElementById(fieldId(focusedHeadingKey));
            target?.scrollIntoView({ block: 'nearest' });
            if (target && !readOnly) {
              (
                target.querySelector<HTMLElement>(
                  'input:not([disabled]), [contenteditable="true"]'
                ) ?? target
              ).focus();
            }
          },
        },
        paper: {
          sx: {
            m: { xs: 1, sm: 3 },
            width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 48px)' },
            maxWidth: 720,
            borderRadius: { xs: 2, sm: 3 },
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
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: '1 1 auto' }}
      >
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2, overscrollBehavior: 'contain' }}>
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
              rowGap: 1.75,
              alignItems: 'start',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
            }}
          >
            <Field.Text
              name="title"
              label={templateMode ? 'ชื่อแม่แบบ' : 'ชื่อเอกสารของฉัน'}
              autoFocus={!readOnly && !focusedHeadingKey}
              required
              sx={{ gridColumn: '1 / -1' }}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
            {templateMode && (
              <Field.Text
                name="templateUrlSlug"
                label="Slug"
                disabled={slugLocked || saving}
                helperText={slugLocked ? 'ใช้ใน URL ของแม่แบบ' : 'เว้นว่างเพื่อใช้ UUID อัตโนมัติ'}
                sx={{ gridColumn: '1 / -1' }}
              />
            )}
            {systemTemplateEditor && (
              <Field.Autocomplete
                name="content.defaultDocumentTypeName"
                size="small"
                label="ประเภทเอกสารเริ่มต้น"
                freeSoloText
                forcePopupIcon
                options={SYSTEM_TEMPLATE_DEFAULT_TYPE_NAMES.map((name) => ({ id: name, name }))}
                disabled={readOnly || saving}
                helperText="เลือกหรือพิมพ์ชื่อประเภทที่เปิดใช้งานในโรงเรียน"
                slotProps={{ textfield: { slotProps: { htmlInput: { maxLength: 200 } } } }}
              />
            )}
            {systemTemplateEditor && (
              <Field.Checkbox
                name="content.marketplaceFree"
                label="เปิดให้สร้างฟรีใน Marketplace"
                disabled={readOnly || saving}
              />
            )}
            {!templateMode && (
              <Field.Select
                name="content.documentTypeId"
                size="small"
                label="ประเภทเอกสาร"
                required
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
                <MenuItem value="" disabled>
                  เลือกประเภทเอกสาร
                </MenuItem>
                {selectedTypeUnavailable && (
                  <MenuItem
                    value={documentTypeId}
                    disabled
                    sx={
                      externalTypeNames.has(selectedTypeName.trim())
                        ? { display: 'none' }
                        : undefined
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
            )}
            {!templateMode && schoolId && (
              <Field.Select
                name="content.departmentId"
                size="small"
                label="หน่วยงาน"
                disabled={readOnly || saving || departments.isFetching}
                helperText={departments.isError ? 'โหลดรายชื่อหน่วยงานไม่สำเร็จ' : undefined}
              >
                <MenuItem value="">ไม่ระบุหน่วยงาน</MenuItem>
                {departmentId && !departments.data?.some(({ id }) => id === departmentId) && (
                  <MenuItem value={departmentId} disabled>
                    หน่วยงานเดิม
                  </MenuItem>
                )}
                {(departments.data ?? []).map(({ id, name }) => (
                  <MenuItem key={id} value={id}>
                    {name}
                  </MenuItem>
                ))}
              </Field.Select>
            )}
            {showPurpose && (
              <Field.Text
                name="purpose"
                size="small"
                label={templateMode ? 'รายละเอียดแม่แบบ' : 'รายละเอียดเอกสาร'}
                multiline
                minRows={2}
                sx={{ gridColumn: '1 / -1' }}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            )}
            {showHeadingFields && (
              <>
                <Box
                  sx={{
                    gridColumn: '1 / -1',
                    display: 'grid',
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
                    gap: 1.5,
                    p: { xs: 1.5, sm: 2 },
                    bgcolor: 'background.neutral',
                    borderRadius: 1.5,
                    alignItems: 'start',
                  }}
                >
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
                    slotProps={{ textField: { fullWidth: true, size: 'small' } }}
                  />
                  {showNumber && (
                    <Box id={fieldId('number')} tabIndex={-1} sx={{ minWidth: 0 }}>
                      <Field.Text
                        name="content.documentNumber"
                        size="small"
                        label={fieldLabel('number', 'เลขที่เอกสาร')}
                        disabled={!templateMode || readOnly || saving}
                        helperText={
                          templateMode
                            ? undefined
                            : !readOnly &&
                                !documentNumber &&
                                numberingPermission.isSuccess &&
                                !numberingPermission.data
                              ? 'ยังไม่ได้ออกเลข · ติดต่อผู้ดูแลเพื่อขอสิทธิ์ออกเลข'
                              : DOCUMENT_ISSUE_STATUSES[issueStatus]
                        }
                        slotProps={{
                          htmlInput: { readOnly: !templateMode },
                          inputLabel: { shrink: true },
                        }}
                      />
                    </Box>
                  )}
                  {showNumber &&
                    !templateMode &&
                    !readOnly &&
                    !documentNumber &&
                    numberingPermission.data === true && (
                      <Box sx={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          aria-haspopup="dialog"
                          disabled={saving}
                          onClick={onChooseNumber}
                        >
                          เลือกการออกเลข
                        </Button>
                        <Box
                          component="span"
                          sx={{ typography: 'body2', color: 'text.secondary', alignSelf: 'center' }}
                        >
                          {issueNumber
                            ? issueDepartmentId
                              ? `ออกเลขตามฝ่ายเมื่อบันทึก · ${departments.data?.find(({ id }) => id === issueDepartmentId)?.name ?? 'ฝ่ายที่เลือก'}`
                              : 'ออกเลขกลางเมื่อบันทึก'
                            : 'ยังไม่ออกเลข'}
                        </Box>
                      </Box>
                    )}
                </Box>
                <Field.Text
                  name="content.subject"
                  label="เรื่อง"
                  size="small"
                  sx={{ gridColumn: '1 / -1' }}
                />
                {showRecipient && (
                  <DocumentMasterFieldInput
                    name="content.recipient"
                    id={fieldId('recipient')}
                    label={fieldLabel('recipient', 'เรียน / ผู้รับ')}
                    source={fieldFor('recipient')?.optionSource}
                    schoolId={schoolId}
                    disabled={readOnly || saving}
                  >
                    {fieldFor('recipient')?.optionSource === 'manual' ? (
                      <Field.Text
                        name="content.recipient"
                        id={fieldId('recipient')}
                        label={fieldLabel('recipient', 'เรียน / ผู้รับ')}
                      />
                    ) : (
                      <Field.Autocomplete
                        size="small"
                        name="content.recipient"
                        id={fieldId('recipient')}
                        label={fieldLabel('recipient', 'เรียน / ผู้รับ')}
                        freeSoloText
                        forcePopupIcon
                        disabled={readOnly || saving}
                        loading={contactGroups.isFetching}
                        loadingText="กำลังโหลดกลุ่มรายชื่อ…"
                        options={contactGroups.data ?? []}
                        sx={{ gridColumn: '1 / -1' }}
                      />
                    )}
                  </DocumentMasterFieldInput>
                )}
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
              </>
            )}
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
            {showHeadingFields && showDepartment && (
              <DocumentMasterFieldInput
                name="content.department"
                id={fieldId('department')}
                label={fieldLabel('department', 'ส่วนราชการ / หน่วยงาน')}
                source={fieldFor('department')?.optionSource}
                schoolId={schoolId}
                disabled={readOnly || saving}
                editableText
              >
                <Field.Text
                  name="content.department"
                  id={fieldId('department')}
                  label={fieldLabel('department', 'ส่วนราชการ / หน่วยงาน')}
                  disabled={readOnly || saving}
                />
              </DocumentMasterFieldInput>
            )}
            {showHeadingFields && showPhone && (
              <DocumentMasterFieldInput
                name="content.departmentPhone"
                id={fieldId('phone')}
                label={fieldLabel('phone', 'โทรศัพท์')}
                source={fieldFor('phone')?.optionSource}
                schoolId={schoolId}
                disabled={readOnly || saving}
              >
                <Field.Text
                  name="content.departmentPhone"
                  id={fieldId('phone')}
                  label={fieldLabel('phone', 'โทรศัพท์')}
                />
              </DocumentMasterFieldInput>
            )}
            {hasField('references') && (
              <DocumentMasterFieldInput
                name="content.references"
                id={fieldId('references')}
                label={fieldLabel('references', 'หนังสือที่อ้างถึง')}
                source={fieldFor('references')?.optionSource}
                schoolId={schoolId}
                disabled={readOnly || saving}
              >
                <Field.Text
                  name="content.references"
                  id={fieldId('references')}
                  label={fieldLabel('references', 'หนังสือที่อ้างถึง')}
                  sx={{ gridColumn: '1 / -1' }}
                />
              </DocumentMasterFieldInput>
            )}
            {customFields.map((field) => {
              const { key, kind } = field;
              const label = getDocumentFieldPrompt(field);
              const name = `content.documentFieldValues.${key}` as const;
              if (!isCustomDocumentField(kind)) return null;
              return (
                <Box
                  key={key}
                  id={fieldId(key)}
                  tabIndex={-1}
                  sx={kind === 'textarea' ? { gridColumn: '1 / -1' } : undefined}
                >
                  {isDocumentOrderIssuerField(field) ? (
                    <DocumentMasterFieldInput
                      name={name}
                      label={label}
                      source={field.optionSource}
                      schoolId={schoolId}
                      disabled={readOnly || saving}
                      editableText
                    >
                      <Field.Text name={name} label={label} disabled={readOnly || saving} />
                    </DocumentMasterFieldInput>
                  ) : (
                    <DocumentCustomFieldInput
                      name={name}
                      label={label}
                      kind={kind}
                      source={field.optionSource}
                      dateDisplay={field.dateDisplay}
                      schoolId={schoolId}
                      disabled={readOnly || saving}
                      onDateChange={(date) => setValue(name, date, { shouldDirty: true })}
                    />
                  )}
                </Box>
              );
            })}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: { xs: 2, sm: 3 }, py: 1.5, flexShrink: 0, gap: 1 }}>
          {!readOnly && (
            <Button
              type="button"
              variant="outlined"
              color="inherit"
              size="medium"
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
            size="medium"
            color="primary"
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
