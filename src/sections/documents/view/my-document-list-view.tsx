'use client';

import type { UserDocument } from '../document-actions';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import ToggleButton from '@mui/material/ToggleButton';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { toThaiDigits } from 'src/lib/document-numbering';

import { toast } from 'src/components/snackbar';
import { RemixIcon, RiFileCopyLine } from 'src/components/remix-icon';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { DocumentDeleteDialog } from '../components/document-delete-dialog';
import { EXTERNAL_DOCUMENT_TYPES, getSchoolDocumentTemplate } from '../document-catalog';
import {
  DocumentListCard,
  DOCUMENT_CARD_STATUS,
  getDocumentCardStatus,
  documentCardMenuButtonSx,
} from '../components/document-list-card';
import {
  listMyDocuments,
  updateMyDocumentStatus,
  listMyInternalDocuments,
  listDocumentTypeOptions,
  listMyExternalCorrespondence,
} from '../document-actions';

// ----------------------------------------------------------------------

function getDocumentTypeName(
  document: UserDocument,
  template = getSchoolDocumentTemplate(document.template_slug)
) {
  if (document.incoming_registration) {
    return (
      document.incoming_registration.documentTypeName?.trim() || EXTERNAL_DOCUMENT_TYPES.incoming
    );
  }
  if (document.outgoing_registration) return EXTERNAL_DOCUMENT_TYPES.outgoing;
  return document.content?.documentTypeName?.trim() || template?.code || 'ยังไม่ระบุประเภท';
}

function selectInternalDocuments(documents: UserDocument[]) {
  return documents.filter((document) => {
    const typeName = getDocumentTypeName(document);
    return (
      document.status !== 'reserved' &&
      (!document.reserved_at || Boolean(document.content)) &&
      !document.incoming_registration &&
      !document.outgoing_registration &&
      typeName !== EXTERNAL_DOCUMENT_TYPES.incoming &&
      typeName !== EXTERNAL_DOCUMENT_TYPES.outgoing &&
      typeName !== 'หนังสือส่งออกภายนอก'
    );
  });
}

function getDocumentNumberLabel(document: UserDocument) {
  if (document.incoming_registration) {
    return `เลขทะเบียนรับ ${document.incoming_registration.registrationNumber}`;
  }
  return document.document_number ? `เลขที่ ${document.document_number}` : undefined;
}

function getSenderOrganization(document: UserDocument) {
  return (
    document.incoming_registration?.senderOrganizationName?.trim() ||
    document.content?.externalOrganizationName?.trim()
  );
}

function DocumentCurrentLocation({
  document,
  author,
}: {
  document: UserDocument;
  author?: string;
}) {
  if (!document.current_work) return null;
  const location = document.archive_location
    ? 'จัดเก็บโดยผู้จัดทำ'
    : document.status === 'ready' && document.forwarding_status !== 'pending'
      ? 'ดำเนินการเสร็จแล้ว'
      : document.status === 'cancelled'
        ? 'สิ้นสุดเส้นทาง'
        : document.status === 'submitted' || document.forwarding_status === 'pending'
          ? [
              ...new Set(
                document.current_work.map(
                  ({ assignee_name, role_name }) => `${assignee_name} · ${role_name}`
                )
              ),
            ].join(', ') || 'รอมอบหมายงาน'
          : author || 'ผู้จัดทำ';

  return (
    <Typography
      variant="caption"
      color="text.secondary"
      component="div"
      sx={{ mt: 0.5, overflowWrap: 'anywhere' }}
    >
      {location}
    </Typography>
  );
}

export function MyDocumentListView({
  detailBasePath = paths.admin.documents.root,
  allowGrid = false,
  showUpdatedAt = false,
  showNumberUnderTitle = false,
  externalCorrespondence = false,
  initialDirection = 'incoming',
}: {
  detailBasePath?: string;
  allowGrid?: boolean;
  showUpdatedAt?: boolean;
  showNumberUnderTitle?: boolean;
  externalCorrespondence?: boolean;
  initialDirection?: keyof typeof EXTERNAL_DOCUMENT_TYPES;
}) {
  const { user } = useAuthContext();
  const creatorName = user?.displayName;
  const queryClient = useQueryClient();
  const table = useTable({ defaultRowsPerPage: 10 });
  const [search, setSearch] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const hideExternalDocuments = !externalCorrespondence;
  const showTypeFilter = !externalCorrespondence && detailBasePath === paths.admin.documents.root;
  const [direction, setDirection] = useState(initialDirection);
  const typeName = EXTERNAL_DOCUMENT_TYPES[direction];
  const useIncomingRegistration =
    externalCorrespondence && detailBasePath === paths.admin.documents.root;
  const useIncomingForm = useIncomingRegistration && direction === 'incoming';
  const showDocumentNumberColumn = !externalCorrespondence;
  const columnCount =
    5 + 3 * Number(useIncomingForm) + Number(showUpdatedAt) + Number(showDocumentNumberColumn);
  const useOutgoingForm = useIncomingRegistration && direction === 'outgoing';
  const useTeacherExternalEditor =
    externalCorrespondence && detailBasePath === paths.teacher.documents.root;
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const schoolId = user?.school_id;
  const { data: school } = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => getSchool(schoolId),
    enabled: viewMode === 'grid' && Boolean(schoolId),
  });
  const [menu, setMenu] = useState<{ anchor: HTMLElement; document: UserDocument } | null>(null);
  const [deletingDocument, setDeletingDocument] = useState<UserDocument | null>(null);
  const {
    data: documents = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: useIncomingRegistration
      ? ['my-documents', user?.school_id, user?.id, 'external-correspondence']
      : ['my-documents', user?.school_id, user?.id, ...(hideExternalDocuments ? ['internal'] : [])],
    queryFn: useIncomingRegistration
      ? listMyExternalCorrespondence
      : hideExternalDocuments
        ? listMyInternalDocuments
        : listMyDocuments,
    select: hideExternalDocuments ? selectInternalDocuments : undefined,
  });
  const typeOptions = useQuery({
    queryKey: ['document-type-options', schoolId, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: externalCorrespondence && Boolean(schoolId),
  });
  const externalType = typeOptions.data?.find((type) => type.name.trim() === typeName);

  const documentTypes = useMemo(() => {
    if (!showTypeFilter) return [];
    const names = new Set(documents.map((document) => getDocumentTypeName(document)));
    if (selectedType) names.add(selectedType);
    return [...names].sort((a, b) => a.localeCompare(b, 'th'));
  }, [documents, selectedType, showTypeFilter]);

  const statusMutation = useMutation({
    mutationFn: (id: string) => updateMyDocumentStatus(id, 'cancel'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['my-documents'] });
      toast.success('ยกเลิกเอกสารแล้ว');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const filteredDocuments = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('th');
    return documents.filter((document) => {
      if (
        externalCorrespondence &&
        (document.incoming_registration
          ? direction !== 'incoming'
          : document.outgoing_registration
            ? direction !== 'outgoing'
            : (!externalType || document.content?.documentTypeId !== externalType.id) &&
              document.content?.documentTypeName?.trim() !== typeName)
      )
        return false;
      if (showTypeFilter && selectedType && getDocumentTypeName(document) !== selectedType) {
        return false;
      }
      if (showTypeFilter && selectedStatus && document.status !== selectedStatus) return false;
      if (!keyword) return true;
      const template = getSchoolDocumentTemplate(document.template_slug);
      return [
        document.title,
        document.purpose,
        getDocumentTypeName(document, template),
        document.incoming_registration || document.outgoing_registration
          ? undefined
          : template?.name,
        document.incoming_registration?.registrationNumber,
        (document.incoming_registration || useIncomingForm) && getSenderOrganization(document),
        document.outgoing_registration?.organizationName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('th')
        .includes(keyword);
    });
  }, [
    direction,
    documents,
    externalCorrespondence,
    externalType,
    search,
    selectedType,
    selectedStatus,
    showTypeFilter,
    typeName,
    useIncomingForm,
  ]);
  const visibleDocuments = rowInPage(filteredDocuments, table.page, table.rowsPerPage);
  const documentHref = (document: UserDocument) =>
    useIncomingRegistration && document.outgoing_registration
      ? `${paths.admin.documents.externalCorrespondence}/outgoing/${document.id}`
      : document.incoming_registration && detailBasePath === paths.admin.documents.root
        ? `${paths.admin.documents.externalCorrespondence}/${document.id}`
        : `${detailBasePath}/my/${document.id}${externalCorrespondence ? `?from=external-correspondence&direction=${direction}` : ''}`;

  return (
    <>
      <Box
        sx={{
          mb: 4,
          gap: 2,
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography component="h1" variant="h3">
            {externalCorrespondence ? 'หนังสือรับ–ส่งภายนอก' : 'เอกสารของฉัน'}
          </Typography>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>
            {externalCorrespondence
              ? 'จัดการหนังสือรับและหนังสือส่งภายนอกของคุณ'
              : 'สร้างเอกสารจากแม่แบบและติดตามสถานะเอกสารที่คุณจัดทำ'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {!externalCorrespondence && (
            <Button component={RouterLink} href={`${detailBasePath}/reserve`} variant="outlined">
              จองเลขล่วงหน้า
            </Button>
          )}
          <Button
            variant="contained"
            component={RouterLink}
            href={
              useIncomingForm
                ? `${paths.admin.documents.externalCorrespondence}/new`
                : useOutgoingForm
                  ? `${paths.admin.documents.externalCorrespondence}/outgoing/new`
                  : useTeacherExternalEditor && externalType
                    ? `${paths.teacher.documents.root}/new?documentType=${externalType.id}&from=external-correspondence`
                    : `${detailBasePath}/new`
            }
            disabled={useTeacherExternalEditor && !externalType}
            startIcon={<RemixIcon icon="mingcute:add-line" />}
          >
            {useOutgoingForm
              ? 'ลงทะเบียนหนังสือส่งภายนอก'
              : externalCorrespondence
                ? `สร้าง${typeName}`
                : 'สร้างเอกสาร'}
          </Button>
        </Box>
      </Box>

      {externalCorrespondence && (
        <>
          <Tabs
            value={direction}
            aria-label="ประเภทหนังสือภายนอก"
            onChange={(_, next: keyof typeof EXTERNAL_DOCUMENT_TYPES) => {
              setDirection(next);
              table.onResetPage();
            }}
            sx={{ mb: 2 }}
          >
            <Tab value="incoming" label="หนังสือรับ" />
            <Tab value="outgoing" label="หนังสือส่ง" />
          </Tabs>
          {!useIncomingForm && !useOutgoingForm && !typeOptions.isPending && !externalType && (
            <Alert severity={typeOptions.isError ? 'error' : 'info'} sx={{ mb: 2 }}>
              {typeOptions.isError
                ? 'โหลดประเภทเอกสารไม่สำเร็จ'
                : `ยังไม่มีประเภท ${typeName} ที่เปิดใช้งานในข้อมูลหลัก`}
            </Alert>
          )}
        </>
      )}

      {isError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => refetch()}>
              ลองอีกครั้ง
            </Button>
          }
          sx={{ mb: 3 }}
        >
          ไม่สามารถโหลดเอกสารของคุณได้
        </Alert>
      )}

      <Card
        variant="outlined"
        sx={
          viewMode === 'grid' ? { bgcolor: 'transparent', border: 0, boxShadow: 'none' } : undefined
        }
      >
        <Box
          sx={{
            gap: 2,
            py: 2.5,
            px: viewMode === 'grid' ? 0 : 2.5,
            display: 'flex',
            alignItems: { xs: 'stretch', sm: 'center' },
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
          }}
        >
          <Box>
            <Typography component="h2" variant="h6">
              รายการเอกสาร
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {isLoading ? 'กำลังโหลด...' : `${filteredDocuments.length} รายการ`}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <TextField
              size="small"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                table.onResetPage();
              }}
              placeholder="ค้นหาเอกสาร"
              sx={{ width: { xs: 1, sm: 340 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <RemixIcon icon="eva:search-fill" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            {showTypeFilter && (
              <TextField
                select
                size="small"
                label="ประเภท"
                value={selectedType}
                onChange={(event) => {
                  setSelectedType(event.target.value);
                  table.onResetPage();
                }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ width: { xs: 1, sm: 200 } }}
              >
                <MenuItem value="">ทั้งหมด</MenuItem>
                {documentTypes.map((name) => (
                  <MenuItem key={name} value={name}>
                    {name}
                  </MenuItem>
                ))}
              </TextField>
            )}
            {showTypeFilter && (
              <TextField
                select
                size="small"
                label="สถานะ"
                value={selectedStatus}
                onChange={(event) => {
                  setSelectedStatus(event.target.value);
                  table.onResetPage();
                }}
                slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
                sx={{ width: { xs: 1, sm: 170 } }}
              >
                <MenuItem value="">ทั้งหมด</MenuItem>
                {Object.entries(DOCUMENT_CARD_STATUS)
                  .filter(([status]) => status !== 'reserved')
                  .map(([status, { label }]) => (
                    <MenuItem key={status} value={status}>
                      {label}
                    </MenuItem>
                  ))}
              </TextField>
            )}
            {allowGrid && (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={viewMode}
                aria-label="รูปแบบการแสดงเอกสาร"
                onChange={(_, mode: 'table' | 'grid' | null) => {
                  if (mode) {
                    setMenu(null);
                    setViewMode(mode);
                  }
                }}
              >
                <ToggleButton value="table" sx={{ gap: 0.75, px: 1.25 }}>
                  <RemixIcon icon="solar:list-bold" width={18} />
                  ตาราง
                </ToggleButton>
                <ToggleButton value="grid" sx={{ gap: 0.75, px: 1.25 }}>
                  <RemixIcon icon="solar:widget-bold" width={18} />
                  กริด
                </ToggleButton>
              </ToggleButtonGroup>
            )}
          </Box>
        </Box>

        {viewMode === 'grid' ? (
          <Box sx={{ pb: 2.5 }}>
            {isLoading || !visibleDocuments.length ? (
              <Typography
                variant="body2"
                sx={{ py: 8, textAlign: 'center', color: 'text.secondary' }}
              >
                {isLoading
                  ? 'กำลังโหลด...'
                  : documents.length
                    ? 'ไม่พบเอกสารที่ค้นหา'
                    : 'ยังไม่มีเอกสาร กด “สร้างเอกสาร” เพื่อเริ่มต้น'}
              </Typography>
            ) : (
              <Box
                sx={{
                  gap: 2,
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    md: 'repeat(3, minmax(0, 1fr))',
                    lg: 'repeat(4, minmax(0, 1fr))',
                  },
                }}
              >
                {visibleDocuments.map((document) => {
                  const template = getSchoolDocumentTemplate(document.template_slug);
                  const status = getDocumentCardStatus(document);
                  const detailPath = documentHref(document);
                  const numberLabel = getDocumentNumberLabel(document);
                  const isExternal = document.content?.source === 'external';
                  const logoUrl = isExternal
                    ? document.content?.organizationLogoUrl
                    : school?.logo_url;

                  return (
                    <DocumentListCard
                      key={document.id}
                      title={document.title}
                      href={detailPath}
                      logoUrl={logoUrl}
                      logoAlt={isExternal ? 'โลโก้หน่วยงานภายนอก' : 'โลโก้โรงเรียน'}
                      badge={
                        <Chip
                          size="small"
                          variant="soft"
                          color={status.color}
                          label={status.label}
                        />
                      }
                      footer={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                          {creatorName && (
                            <Avatar
                              src={user?.avatar_url ?? user?.photoURL}
                              alt=""
                              sx={{ width: 28, height: 28, fontSize: 12, flexShrink: 0 }}
                            >
                              {creatorName.trim().charAt(0)}
                            </Avatar>
                          )}
                          <Box
                            sx={{
                              display: 'grid',
                              gap: 0.125,
                              minWidth: 0,
                            }}
                          >
                            {creatorName && (
                              <Typography
                                variant="caption"
                                color="text.primary"
                                fontWeight="fontWeightSemiBold"
                                noWrap
                                title={`ผู้สร้าง ${creatorName}`}
                                aria-label={`ผู้สร้าง ${creatorName}`}
                              >
                                {creatorName}
                              </Typography>
                            )}
                            <Typography
                              component="time"
                              dateTime={document.updated_at}
                              variant="caption"
                              color="text.secondary"
                              noWrap
                              title={`วันที่แก้ไขล่าสุด ${formatThaiDate(document.updated_at)}`}
                              aria-label={`วันที่แก้ไขล่าสุด ${formatThaiDate(document.updated_at)}`}
                            >
                              {showUpdatedAt && 'วันที่แก้ไขล่าสุด '}
                              {formatThaiDate(document.updated_at)}
                            </Typography>
                          </Box>
                        </Box>
                      }
                      actions={
                        <IconButton
                          size="small"
                          aria-label={`เมนูเพิ่มเติม ${document.title}`}
                          aria-haspopup="menu"
                          aria-expanded={menu?.document.id === document.id ? true : undefined}
                          onClick={(event) => setMenu({ anchor: event.currentTarget, document })}
                          sx={documentCardMenuButtonSx}
                        >
                          <RemixIcon icon="eva:more-vertical-fill" width={20} />
                        </IconButton>
                      }
                    >
                      {showNumberUnderTitle && numberLabel && (
                        <Typography component="div" variant="caption" color="text.secondary">
                          {numberLabel}
                        </Typography>
                      )}
                      <DocumentCurrentLocation document={document} author={creatorName} />
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {getDocumentTypeName(document, template)}
                        {!showNumberUnderTitle && numberLabel && ` · ${numberLabel}`}
                      </Typography>
                      {useIncomingForm && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ mt: 0.5, overflowWrap: 'anywhere' }}
                        >
                          จากหน่วยงาน {getSenderOrganization(document) ?? '—'}
                        </Typography>
                      )}
                      {document.purpose && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{
                            mt: 0.5,
                            display: '-webkit-box',
                            WebkitBoxOrient: 'vertical',
                            WebkitLineClamp: 2,
                            overflow: 'hidden',
                          }}
                        >
                          {document.purpose}
                        </Typography>
                      )}
                    </DocumentListCard>
                  );
                })}
              </Box>
            )}
          </Box>
        ) : (
          <TableContainer>
            <Table sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow>
                  {useIncomingForm && (
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>เลขรับเข้า</TableCell>
                  )}
                  <TableCell>เอกสาร</TableCell>
                  {showDocumentNumberColumn && <TableCell>เลขที่เอกสาร</TableCell>}
                  <TableCell>{useIncomingForm ? 'กลุ่มเรียน' : 'ประเภท'}</TableCell>
                  {useIncomingForm && <TableCell>จากหน่วยงาน</TableCell>}
                  {useIncomingForm && <TableCell>คนรับเข้า</TableCell>}
                  <TableCell>วันที่สร้าง</TableCell>
                  {showUpdatedAt && <TableCell>วันที่แก้ไขล่าสุด</TableCell>}
                  <TableCell>สถานะ</TableCell>
                  <TableCell align="right">จัดการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={columnCount}>กำลังโหลด...</TableCell>
                  </TableRow>
                )}
                {!isLoading &&
                  visibleDocuments.map((document) => {
                    const template = getSchoolDocumentTemplate(document.template_slug);
                    const status = getDocumentCardStatus(document);
                    const documentType = getDocumentTypeName(document, template);
                    const registration = document.incoming_registration;
                    const incomingDocumentNumber = registration?.documentNumber?.trim();
                    const numberLabel =
                      useIncomingForm && registration
                        ? incomingDocumentNumber && `เลขที่ ${incomingDocumentNumber}`
                        : getDocumentNumberLabel(document);

                    return (
                      <TableRow key={document.id} hover>
                        {useIncomingForm && (
                          <TableCell>
                            {registration?.registrationNumber
                              ? toThaiDigits(registration.registrationNumber)
                              : '—'}
                          </TableCell>
                        )}
                        <TableCell sx={{ maxWidth: 360 }}>
                          <Typography variant="subtitle2">{document.title}</Typography>
                          {!showDocumentNumberColumn && !showNumberUnderTitle && numberLabel && (
                            <Typography variant="caption" component="div" color="text.secondary">
                              {numberLabel}
                            </Typography>
                          )}

                          {document.purpose && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              title={document.purpose}
                              sx={{
                                display: '-webkit-box',
                                WebkitBoxOrient: 'vertical',
                                WebkitLineClamp: 2,
                                overflow: 'hidden',
                                overflowWrap: 'anywhere',
                              }}
                            >
                              {document.purpose}
                            </Typography>
                          )}
                        </TableCell>
                        {showDocumentNumberColumn && (
                          <TableCell sx={{ maxWidth: 180, overflowWrap: 'anywhere' }}>
                            {document.document_number
                              ? toThaiDigits(document.document_number)
                              : '—'}
                          </TableCell>
                        )}
                        {useIncomingForm ? (
                          <TableCell sx={{ maxWidth: 240, overflowWrap: 'anywhere' }}>
                            {registration?.recipient?.trim() || '—'}
                          </TableCell>
                        ) : (
                          <TableCell>
                            <Typography variant="body2">{documentType}</Typography>
                            {!registration &&
                              !document.outgoing_registration &&
                              template?.name !== documentType && (
                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                  {(template?.name && `แม่แบบ${template?.name}`) ??
                                    (document.status === 'reserved'
                                      ? 'เลือกแม่แบบเมื่อเริ่มเขียน'
                                      : '-')}
                                </Typography>
                              )}
                          </TableCell>
                        )}
                        {useIncomingForm && (
                          <TableCell sx={{ maxWidth: 240, overflowWrap: 'anywhere' }}>
                            {getSenderOrganization(document) ?? '—'}
                          </TableCell>
                        )}
                        {useIncomingForm && (
                          <TableCell sx={{ maxWidth: 240, overflowWrap: 'anywhere' }}>
                            {registration?.registeredByName?.trim() || '—'}
                          </TableCell>
                        )}
                        <TableCell>
                          {externalCorrespondence || showUpdatedAt ? (
                            <DocumentDateTime value={document.created_at} />
                          ) : (
                            formatThaiDate(document.created_at)
                          )}
                          {document.planned_date && (
                            <Typography variant="caption" component="div">
                              วางแผน {document.planned_date}
                            </Typography>
                          )}
                        </TableCell>
                        {showUpdatedAt && (
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <DocumentDateTime value={document.updated_at} />
                          </TableCell>
                        )}
                        <TableCell>
                          <Chip
                            size="small"
                            variant="soft"
                            color={status.color}
                            label={status.label}
                          />
                          <DocumentCurrentLocation document={document} author={creatorName} />
                        </TableCell>
                        <TableCell align="right">
                          <Box sx={{ gap: 1, display: 'flex', justifyContent: 'flex-end' }}>
                            {document.status === 'draft' && (
                              <>
                                <IconButton
                                  size="small"
                                  aria-label={`แก้ไข ${document.title}`}
                                  component={RouterLink}
                                  href={documentHref(document)}
                                >
                                  <RemixIcon icon="solar:pen-bold" width={18} />
                                </IconButton>
                                <IconButton
                                  size="small"
                                  color="error"
                                  aria-label={`ลบ ${document.title}`}
                                  onClick={() => setDeletingDocument(document)}
                                >
                                  <RemixIcon icon="solar:trash-bin-trash-bold" width={18} />
                                </IconButton>
                              </>
                            )}
                            <IconButton
                              size="small"
                              aria-label={`เมนูเพิ่มเติม ${document.title}`}
                              aria-haspopup="menu"
                              aria-expanded={menu?.document.id === document.id ? true : undefined}
                              onClick={(event) =>
                                setMenu({ anchor: event.currentTarget, document })
                              }
                            >
                              <RemixIcon icon="eva:more-vertical-fill" width={20} />
                            </IconButton>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                {!isLoading && !filteredDocuments.length && (
                  <TableRow>
                    <TableCell
                      colSpan={columnCount}
                      sx={{ py: 8, textAlign: 'center', color: 'text.secondary' }}
                    >
                      {documents.length
                        ? 'ไม่พบเอกสารที่ค้นหา'
                        : 'ยังไม่มีเอกสาร กด “สร้างเอกสาร” เพื่อเริ่มต้น'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        <TablePaginationCustom
          page={table.page}
          count={filteredDocuments.length}
          rowsPerPage={table.rowsPerPage}
          rowsPerPageOptions={[10, 25, 50]}
          onPageChange={table.onChangePage}
          onRowsPerPageChange={table.onChangeRowsPerPage}
          labelRowsPerPage="แสดงต่อหน้า"
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} จาก ${count}`}
          getItemAriaLabel={(type) => {
            if (type === 'first') return 'หน้าแรก';
            if (type === 'last') return 'หน้าสุดท้าย';
            if (type === 'next') return 'หน้าถัดไป';
            return 'หน้าก่อนหน้า';
          }}
          sx={{ borderTop: '1px solid', borderColor: 'divider' }}
        />
      </Card>

      <Menu
        anchorEl={menu?.anchor}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: { sx: { maxWidth: 'calc(100vw - 32px)' } },
          list: {
            sx: {
              '& .MuiMenuItem-root': {
                gap: 1,
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
                '& > svg': { flexShrink: 0 },
              },
            },
          },
        }}
      >
        <MenuItem
          component={RouterLink}
          href={menu ? documentHref(menu.document) : detailBasePath}
          onClick={() => setMenu(null)}
        >
          <RemixIcon icon="solar:file-check-outline" width={18} aria-hidden />
          ดูรายละเอียดเอกสาร
        </MenuItem>
        {menu && !externalCorrespondence && menu.document.status !== 'reserved' && (
          <MenuItem
            component={RouterLink}
            href={`${detailBasePath}/new?copyDocument=${encodeURIComponent(menu.document.id)}`}
            onClick={() => setMenu(null)}
          >
            <RiFileCopyLine size={18} aria-hidden />
            ทำสำเนาเอกสาร
          </MenuItem>
        )}
        {viewMode === 'grid' && menu?.document.status === 'draft' && (
          <MenuItem
            component={RouterLink}
            href={documentHref(menu.document)}
            onClick={() => setMenu(null)}
          >
            <RemixIcon icon="solar:pen-outline" width={18} aria-hidden />
            แก้ไขเอกสาร
          </MenuItem>
        )}
        {viewMode === 'grid' && menu?.document.status === 'draft' && (
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => {
              setDeletingDocument(menu.document);
              setMenu(null);
            }}
          >
            <RemixIcon icon="solar:trash-bin-trash-outline" width={18} aria-hidden />
            ลบเอกสาร
          </MenuItem>
        )}
        {menu?.document.status === 'reserved' && (
          <MenuItem
            component={RouterLink}
            href={documentHref(menu.document)}
            onClick={() => setMenu(null)}
          >
            <RemixIcon icon="solar:file-text-outline" width={18} aria-hidden />
            เติมเนื้อหาเลขที่จอง
          </MenuItem>
        )}
        {menu?.document.status === 'reserved' && (
          <MenuItem
            disabled={statusMutation.isPending}
            sx={{ color: 'error.main' }}
            onClick={() => {
              statusMutation.mutate(menu.document.id);
              setMenu(null);
            }}
          >
            <RemixIcon icon="solar:close-circle-outline" width={18} aria-hidden />
            ยกเลิกการจอง
          </MenuItem>
        )}
      </Menu>
      <DocumentDeleteDialog document={deletingDocument} onClose={() => setDeletingDocument(null)} />
    </>
  );
}

const thaiDate = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium',
  timeZone: 'Asia/Bangkok',
});
const thaiTime = new Intl.DateTimeFormat('th-TH', {
  timeStyle: 'short',
  timeZone: 'Asia/Bangkok',
});

function DocumentDateTime({ value }: { value: string }) {
  const date = new Date(value);
  return (
    <Box component="time" dateTime={value} sx={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
      {thaiDate.format(date)}
      <Typography component="span" variant="caption" color="text.secondary" display="block">
        เวลา {thaiTime.format(date)} น.
      </Typography>
    </Box>
  );
}

function formatThaiDate(value: string) {
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
