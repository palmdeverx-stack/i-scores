'use client';

import type { UserDocument, UserDocumentStatus } from '../document-actions';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Menu from '@mui/material/Menu';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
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

import { toast } from 'src/components/snackbar';
import { RemixIcon } from 'src/components/remix-icon';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { DocumentDeleteDialog } from '../components/document-delete-dialog';
import { EXTERNAL_DOCUMENT_TYPES, getSchoolDocumentTemplate } from '../document-catalog';
import {
  listMyDocuments,
  updateMyDocumentStatus,
  listDocumentTypeOptions,
  listMyExternalCorrespondence,
} from '../document-actions';

// ----------------------------------------------------------------------

const STATUS_CONFIG: Record<
  UserDocumentStatus,
  { label: string; color: 'default' | 'info' | 'success' | 'warning' }
> = {
  reserved: { label: 'จองเลขแล้ว', color: 'info' },
  draft: { label: 'ฉบับร่าง', color: 'warning' },
  submitted: { label: 'ส่งดำเนินการแล้ว', color: 'info' },
  ready: { label: 'พร้อมใช้งาน', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'default' },
};

export function MyDocumentListView({
  detailBasePath = paths.admin.documents.root,
  allowGrid = false,
  externalCorrespondence = false,
  initialDirection = 'incoming',
}: {
  detailBasePath?: string;
  allowGrid?: boolean;
  externalCorrespondence?: boolean;
  initialDirection?: keyof typeof EXTERNAL_DOCUMENT_TYPES;
}) {
  const { user } = useAuthContext();
  const creatorName = user?.displayName;
  const queryClient = useQueryClient();
  const table = useTable({ defaultRowsPerPage: 10 });
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState(initialDirection);
  const typeName = EXTERNAL_DOCUMENT_TYPES[direction];
  const useIncomingRegistration =
    externalCorrespondence && detailBasePath === paths.admin.documents.root;
  const useIncomingForm = useIncomingRegistration && direction === 'incoming';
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
      : ['my-documents', user?.school_id, user?.id],
    queryFn: useIncomingRegistration ? listMyExternalCorrespondence : listMyDocuments,
  });
  const typeOptions = useQuery({
    queryKey: ['document-type-options', schoolId, 'with-source-rule'],
    queryFn: listDocumentTypeOptions,
    enabled: externalCorrespondence && Boolean(schoolId),
  });
  const externalType = typeOptions.data?.find((type) => type.name.trim() === typeName);

  const statusMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'submit' | 'cancel' }) =>
      updateMyDocumentStatus(id, action),
    onSuccess: async (document) => {
      await queryClient.invalidateQueries({ queryKey: ['my-documents'] });
      toast.success(
        document.status === 'submitted' ? 'ส่งเอกสารดำเนินการแล้ว' : 'ยกเลิกเอกสารแล้ว'
      );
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
      if (!keyword) return true;
      const template = getSchoolDocumentTemplate(document.template_slug);
      return [
        document.title,
        document.purpose,
        template?.code,
        template?.name,
        document.incoming_registration?.registrationNumber,
        document.incoming_registration?.senderOrganizationName,
        document.outgoing_registration?.organizationName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('th')
        .includes(keyword);
    });
  }, [direction, documents, externalCorrespondence, externalType, search, typeName]);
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
                  const status = STATUS_CONFIG[document.status];
                  const detailPath = documentHref(document);
                  const isExternal = document.content?.source === 'external';
                  const logoUrl = isExternal
                    ? document.content?.organizationLogoUrl
                    : school?.logo_url;

                  return (
                    <Card
                      key={document.id}
                      variant="outlined"
                      sx={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}
                    >
                      <Box sx={{ pt: 1.5, px: 1.5, bgcolor: 'primary.lighter' }}>
                        <Box
                          sx={{
                            p: 1.5,
                            minHeight: 164,
                            borderTopLeftRadius: 1,
                            borderTopRightRadius: 1,
                            bgcolor: 'background.paper',
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                            <Avatar
                              variant="square"
                              src={logoUrl || undefined}
                              alt={isExternal ? 'โลโก้หน่วยงานภายนอก' : 'โลโก้โรงเรียน'}
                              slotProps={{
                                img: { loading: 'lazy', referrerPolicy: 'no-referrer' },
                              }}
                              sx={{
                                width: 42,
                                height: 42,
                                bgcolor: 'transparent',
                                color: 'primary.main',
                                '& .MuiAvatar-img': { objectFit: 'contain' },
                              }}
                            >
                              <RemixIcon icon="solar:file-text-bold-duotone" width={32} />
                            </Avatar>
                            <Chip
                              size="small"
                              variant="soft"
                              color={status.color}
                              label={status.label}
                            />
                          </Box>
                          <Box
                            aria-hidden
                            sx={{
                              mt: 3,
                              mb: 1.5,
                              p: 1,
                              border: 1,
                              borderColor: 'divider',
                              borderRadius: 0.75,
                              display: 'grid',
                              placeItems: 'center',
                              gap: 0.75,
                            }}
                          >
                            <Box
                              sx={{
                                width: '65%',
                                height: 5,
                                borderRadius: 1,
                                bgcolor: 'primary.lighter',
                              }}
                            />
                            <Box
                              sx={{
                                width: '80%',
                                height: 5,
                                borderRadius: 1,
                                bgcolor: 'primary.lighter',
                              }}
                            />
                          </Box>
                          <Box
                            aria-hidden
                            sx={{
                              width: '30%',
                              height: 5,
                              borderRadius: 1,
                              bgcolor: 'primary.lighter',
                            }}
                          />
                        </Box>
                      </Box>

                      <Box sx={{ p: 2, flexGrow: 1, overflowWrap: 'anywhere' }}>
                        <Link
                          component={RouterLink}
                          href={detailPath}
                          variant="subtitle1"
                          color="text.primary"
                          underline="hover"
                        >
                          {document.title}
                        </Link>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {document.incoming_registration
                            ? `เลขทะเบียนรับ ${document.incoming_registration.registrationNumber}`
                            : document.document_number
                              ? `เลขที่ ${document.document_number}`
                              : template?.name}
                        </Typography>
                        {document.purpose && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                            {document.purpose}
                          </Typography>
                        )}
                        {creatorName && (
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            ผู้สร้าง {creatorName}
                          </Typography>
                        )}
                      </Box>

                      <Box
                        sx={{
                          px: 2,
                          pb: 2,
                          gap: 1.5,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <Typography variant="caption" color="text.secondary">
                          อัปเดตล่าสุด {formatThaiDate(document.updated_at)}
                        </Typography>
                        <IconButton
                          size="small"
                          aria-label={`เมนูเพิ่มเติม ${document.title}`}
                          aria-haspopup="menu"
                          aria-expanded={menu?.document.id === document.id ? true : undefined}
                          onClick={(event) => setMenu({ anchor: event.currentTarget, document })}
                          sx={{
                            flexShrink: 0,
                            width: 40,
                            height: 40,
                            color: 'primary.dark',
                            bgcolor: 'primary.lighter',
                          }}
                        >
                          <RemixIcon icon="eva:more-vertical-fill" width={20} />
                        </IconButton>
                      </Box>
                    </Card>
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
                  <TableCell>เอกสาร</TableCell>
                  <TableCell>ประเภท</TableCell>
                  <TableCell>วันที่สร้าง</TableCell>
                  <TableCell>สถานะ</TableCell>
                  <TableCell align="right">จัดการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={5}>กำลังโหลด...</TableCell>
                  </TableRow>
                )}
                {!isLoading &&
                  visibleDocuments.map((document) => {
                    const template = getSchoolDocumentTemplate(document.template_slug);
                    const status = STATUS_CONFIG[document.status];

                    return (
                      <TableRow key={document.id} hover>
                        <TableCell sx={{ maxWidth: 360 }}>
                          <Typography variant="subtitle2">{document.title}</Typography>
                          {document.purpose && (
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {document.purpose}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{template?.code ?? '-'}</Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {template?.name ??
                              (document.status === 'reserved'
                                ? 'เลือกแม่แบบเมื่อเริ่มเขียน'
                                : 'ไม่ใช้แม่แบบ')}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {formatThaiDate(document.created_at)}
                          {document.planned_date && (
                            <Typography variant="caption" component="div">
                              วางแผน {document.planned_date}
                            </Typography>
                          )}
                          {(document.incoming_registration || document.document_number) && (
                            <Typography variant="caption" component="div">
                              {document.incoming_registration
                                ? `เลขทะเบียนรับ ${document.incoming_registration.registrationNumber}`
                                : `เลขที่ ${document.document_number}`}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant="soft"
                            color={status.color}
                            label={status.label}
                          />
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
                      colSpan={5}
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
            sx: { '& .MuiMenuItem-root': { whiteSpace: 'normal', overflowWrap: 'anywhere' } },
          },
        }}
      >
        <MenuItem
          component={RouterLink}
          href={menu ? documentHref(menu.document) : detailBasePath}
          onClick={() => setMenu(null)}
        >
          ดูเอกสาร / PDF
        </MenuItem>
        {menu && getSchoolDocumentTemplate(menu.document.template_slug) && (
          <MenuItem
            component={RouterLink}
            href={`${detailBasePath}/${menu.document.template_slug}?preview=1`}
            onClick={() => setMenu(null)}
          >
            ดูแม่แบบ
          </MenuItem>
        )}
        {viewMode === 'grid' && menu?.document.status === 'draft' && (
          <MenuItem
            component={RouterLink}
            href={documentHref(menu.document)}
            onClick={() => setMenu(null)}
          >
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
            ลบเอกสาร
          </MenuItem>
        )}
        {menu?.document.status === 'reserved' && (
          <MenuItem
            component={RouterLink}
            href={documentHref(menu.document)}
            onClick={() => setMenu(null)}
          >
            เติมเนื้อหาเลขที่จอง
          </MenuItem>
        )}
        {menu && (menu.document.status === 'reserved' || menu.document.status === 'draft') && (
          <MenuItem
            disabled={statusMutation.isPending}
            sx={{ color: menu.document.status === 'reserved' ? 'error.main' : undefined }}
            onClick={() => {
              statusMutation.mutate({
                id: menu.document.id,
                action: menu.document.status === 'reserved' ? 'cancel' : 'submit',
              });
              setMenu(null);
            }}
          >
            {menu.document.status === 'reserved' ? 'ยกเลิกการจอง' : 'ส่งดำเนินการ'}
          </MenuItem>
        )}
      </Menu>
      <DocumentDeleteDialog document={deletingDocument} onClose={() => setDeletingDocument(null)} />
    </>
  );
}

function formatThaiDate(value: string) {
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
