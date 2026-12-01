'use client';

import type { SchoolDocumentTemplate } from '../document-catalog';

import { useId, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import ToggleButton from '@mui/material/ToggleButton';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { toast } from 'src/components/snackbar';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';
import {
  RemixIcon,
  RiMore2Line,
  RiPencilLine,
  RiFileAddLine,
  RiFileCopyLine,
  RiFileTextLine,
  RiDeleteBinLine,
  RiFileSearchLine,
} from 'src/components/remix-icon';

import { getSchool } from 'src/sections/school/school-actions';

import { useAuthContext } from 'src/auth/hooks';

import { SCHOOL_DOCUMENT_TEMPLATES } from '../document-catalog';
import { DocumentListCard, documentCardMenuButtonSx } from '../components/document-list-card';
import {
  deleteDocumentTemplate,
  DOCUMENT_TEMPLATES_QUERY_KEY,
  SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY,
} from '../document-template-actions';

// ----------------------------------------------------------------------

type TemplateListItem = SchoolDocumentTemplate & {
  published?: boolean;
  system?: boolean;
  detailBasePath?: string;
  action?: {
    href: string;
    label: string;
    preview: { href: string; label: string };
    create?: { href: string; label: string };
  };
};

type PaperFilter = 'all' | 'portrait' | 'landscape';
type SourceFilter = 'all' | 'school' | 'system';

export function DocumentListView({
  detailBasePath = paths.admin.documents.root,
  createPath = `${detailBasePath}/new`,
  createTemplatePath,
  pageTitle = 'เอกสารเทมเพลต',
  pageDescription = 'เลือกดูโครงสร้างและพรีวิวเอกสาร ก่อนนำแม่แบบไปสร้างเป็นเอกสารของคุณ',
  itemLabel = 'แม่แบบ',
  showMyDocuments = true,
  myDocumentsPath = paths.admin.documents.my,
  templates = SCHOOL_DOCUMENT_TEMPLATES,
  allowGrid = false,
  alwaysPaginate = false,
  showPaper = true,
  filterBySource = false,
}: {
  detailBasePath?: string;
  createPath?: string;
  createTemplatePath?: string;
  pageTitle?: string;
  pageDescription?: string;
  itemLabel?: string;
  showMyDocuments?: boolean;
  myDocumentsPath?: string;
  templates?: TemplateListItem[];
  allowGrid?: boolean;
  alwaysPaginate?: boolean;
  showPaper?: boolean;
  filterBySource?: boolean;
}) {
  const table = useTable({ defaultRowsPerPage: 10 });
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(allowGrid ? 'grid' : 'table');
  const grid = allowGrid && viewMode === 'grid';
  const { user } = useAuthContext();
  const schoolId = user?.school_id;
  const { data: school } = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => getSchool(schoolId),
    enabled: grid && Boolean(schoolId),
  });
  const [paperFilter, setPaperFilter] = useState<PaperFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const documents = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('th');

    return templates.filter((item) => {
      const matchesPaper =
        paperFilter === 'all' ||
        (paperFilter === 'portrait' && item.paper === 'A4 แนวตั้ง') ||
        (paperFilter === 'landscape' && item.paper === 'A4 แนวนอน');
      const matchesSearch =
        !keyword ||
        [item.code, item.name, item.description, item.source]
          .join(' ')
          .toLocaleLowerCase('th')
          .includes(keyword);

      const matchesSource =
        sourceFilter === 'all' || (sourceFilter === 'system' ? item.system : !item.system);
      return matchesPaper && matchesSearch && matchesSource;
    });
  }, [paperFilter, search, sourceFilter, templates]);
  const activePage = Math.min(
    table.page,
    Math.max(0, Math.ceil(documents.length / table.rowsPerPage) - 1)
  );
  const visibleDocuments = rowInPage(documents, activePage, table.rowsPerPage);
  const portraitCount = templates.filter((item) => item.paper === 'A4 แนวตั้ง').length;
  const landscapeCount = templates.length - portraitCount;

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
            {pageTitle}
          </Typography>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>
            {pageDescription}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {showMyDocuments && (
            <Button
              component={RouterLink}
              href={myDocumentsPath}
              variant="outlined"
              startIcon={<RemixIcon icon="solar:documents-bold-duotone" />}
            >
              เอกสารของฉัน
            </Button>
          )}
          {createTemplatePath && (
            <Button
              component={RouterLink}
              href={createTemplatePath}
              variant="contained"
              startIcon={<RemixIcon icon="mingcute:add-line" />}
            >
              สร้างแม่แบบ
            </Button>
          )}
        </Stack>
      </Box>

      {!allowGrid && (
        <Box
          sx={{
            mb: 3,
            gap: 2,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
          }}
        >
          <SummaryCard
            label={`${itemLabel}ทั้งหมด`}
            value={templates.length}
            icon="solar:documents-bold-duotone"
            color="primary"
          />
          <SummaryCard
            label="A4 แนวตั้ง"
            value={portraitCount}
            icon="solar:file-text-bold-duotone"
            color="success"
          />
          <SummaryCard
            label="A4 แนวนอน"
            value={landscapeCount}
            icon="solar:album-bold-duotone"
            color="warning"
          />
        </Box>
      )}

      <Card
        variant="outlined"
        sx={grid ? { bgcolor: 'transparent', border: 0, boxShadow: 'none' } : undefined}
      >
        <Box
          sx={{
            gap: 2,
            py: 2.5,
            px: grid ? 0 : 2.5,
            display: 'flex',
            alignItems: { xs: 'stretch', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            justifyContent: 'space-between',
            borderBottom: grid ? 0 : 1,
            borderColor: 'divider',
          }}
        >
          <Box>
            <Typography component="h2" variant="h6">
              {itemLabel}เอกสาร
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>
              พบ {documents.length} รายการ
            </Typography>
          </Box>
          <Box
            sx={{
              gap: 1.5,
              display: 'flex',
              alignItems: { xs: 'stretch', sm: 'center' },
              flexDirection: { xs: 'column', sm: 'row' },
              flexWrap: 'wrap',
            }}
          >
            <TextField
              size="small"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                table.onResetPage();
              }}
              placeholder={allowGrid ? `ค้นหา${itemLabel}` : 'ค้นหาชื่อ รหัส หรือข้อมูลที่ใช้'}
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
            {filterBySource && (
              <TextField
                select
                size="small"
                label="แหล่งที่มาของแม่แบบ"
                value={sourceFilter}
                onChange={(event) => {
                  setSourceFilter(event.target.value as SourceFilter);
                  table.onResetPage();
                }}
                sx={{ minWidth: 180 }}
              >
                <MenuItem value="all">ทั้งหมด</MenuItem>
                <MenuItem value="school">แม่แบบโรงเรียน</MenuItem>
                <MenuItem value="system">แม่แบบกลาง</MenuItem>
              </TextField>
            )}
            {allowGrid ? (
              <ToggleButtonGroup
                exclusive
                size="small"
                value={viewMode}
                aria-label={`รูปแบบการแสดง${itemLabel}`}
                onChange={(_, mode: 'table' | 'grid' | null) => {
                  if (mode) setViewMode(mode);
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
            ) : (
              <TextField
                select
                size="small"
                label="รูปแบบกระดาษ"
                value={paperFilter}
                onChange={(event) => {
                  setPaperFilter(event.target.value as PaperFilter);
                  table.onResetPage();
                }}
                sx={{ minWidth: 170 }}
              >
                <MenuItem value="all">ทั้งหมด</MenuItem>
                <MenuItem value="portrait">A4 แนวตั้ง</MenuItem>
                <MenuItem value="landscape">A4 แนวนอน</MenuItem>
              </TextField>
            )}
          </Box>
        </Box>

        {grid ? (
          <Box
            sx={{
              display: 'grid',
              gap: 2,
              gridTemplateColumns: {
                xs: 'minmax(0, 1fr)',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(3, minmax(0, 1fr))',
                lg: 'repeat(4, minmax(0, 1fr))',
              },
            }}
          >
            {visibleDocuments.map((document) => (
              <DocumentListCard
                key={`${document.system ? 'system:' : ''}${document.slug}`}
                title={document.name}
                href={
                  document.action?.href ??
                  `${document.detailBasePath ?? detailBasePath}/${document.slug}`
                }
                logoUrl={school?.logo_url}
                badge={showPaper || document.published !== undefined || document.system ? (
                  <Chip
                    size="small"
                    variant="soft"
                    color={document.published === false ? 'warning' : 'primary'}
                    label={
                      document.system && createPath
                        ? 'แม่แบบกลาง'
                        : document.published === undefined
                          ? document.paper
                          : document.published
                            ? 'เผยแพร่แล้ว'
                            : 'ฉบับร่าง'
                    }
                  />
                ) : null}
                actions={
                  <TemplateActionMenu
                    system={document.system}
                    createPath={createPath}
                    createTemplatePath={createTemplatePath}
                    detailBasePath={document.detailBasePath ?? detailBasePath}
                    template={document}
                    card
                  />
                }
              >
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {document.description}
                </Typography>
              </DocumentListCard>
            ))}
          </Box>
        ) : (
          <TableContainer tabIndex={0} role="region" aria-label={`รายการ${itemLabel}เอกสาร`}>
            <Table aria-label={`${itemLabel}เอกสาร`} sx={{ minWidth: 920 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{itemLabel}เอกสาร</TableCell>
                  {showPaper && <TableCell>รูปแบบกระดาษ</TableCell>}
                  <TableCell>ข้อมูลที่ใช้</TableCell>
                  <TableCell align="right">การใช้งาน</TableCell>
                </TableRow>
              </TableHead>

              <TableBody>
                {visibleDocuments.map((document) => (
                  <TableRow
                    key={`${document.system ? 'system:' : ''}${document.slug}`}
                    hover
                    sx={{ '& > *': { verticalAlign: 'top' } }}
                  >
                    <TableCell component="th" scope="row" sx={{ minWidth: 260 }}>
                      <Typography variant="subtitle2">{document.name}</Typography>
                      {document.code !== document.name && (
                        <Typography variant="caption" color="text.secondary">
                          {document.code}
                        </Typography>
                      )}
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {document.description}
                      </Typography>
                    </TableCell>
                    {showPaper && (
                      <TableCell>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={document.system && createPath ? 'แม่แบบกลาง' : document.paper}
                        />
                      </TableCell>
                    )}
                    <TableCell sx={{ minWidth: 180, color: 'text.secondary' }}>
                      {document.source}
                    </TableCell>
                    <TableCell align="right">
                      {allowGrid || document.action ? (
                        <TemplateActionMenu
                          system={document.system}
                          createPath={createPath}
                          createTemplatePath={createTemplatePath}
                          detailBasePath={document.detailBasePath ?? detailBasePath}
                          template={document}
                        />
                      ) : (
                        <TemplateActions
                          createPath={createPath}
                          detailBasePath={document.detailBasePath ?? detailBasePath}
                          slug={document.slug}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        {!documents.length && (
          <Box sx={{ py: 9, px: 2, textAlign: 'center', color: 'text.secondary' }}>
            <RemixIcon icon="solar:file-search-bold-duotone" width={48} />
            <Typography sx={{ mt: 1 }}>
              {search || sourceFilter !== 'all'
                ? `ไม่พบ${itemLabel}ตามตัวกรอง`
                : `ยังไม่มี${itemLabel}เอกสาร`}
            </Typography>
            <Button
              color="inherit"
              onClick={() => {
                setSearch('');
                setPaperFilter('all');
                setSourceFilter('all');
                table.onResetPage();
              }}
              sx={{ mt: 1 }}
            >
              ล้างตัวกรอง
            </Button>
          </Box>
        )}

        {(alwaysPaginate || !allowGrid || templates.length > table.rowsPerPage) && (
          <TablePaginationCustom
            page={activePage}
            count={documents.length}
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
        )}
      </Card>
    </>
  );
}

function TemplateActionMenu({
  detailBasePath,
  createPath,
  createTemplatePath,
  template,
  card = false,
  system = false,
}: {
  detailBasePath: string;
  createPath: string;
  createTemplatePath?: string;
  template: TemplateListItem;
  card?: boolean;
  system?: boolean;
}) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const detailPath = `${detailBasePath}/${template.slug}`;
  const canEdit = !system && template.published !== undefined;
  const masterPreview = detailBasePath === paths.master.systemDocumentTemplates;
  const { user } = useAuthContext();
  const client = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canDelete = template.published !== undefined &&
    (system ? masterPreview && user?.role === 'master_admin' : canEdit && user?.role === 'school_admin');
  const deletion = useMutation({
    mutationFn: () => deleteDocumentTemplate(template.slug, system),
    onSuccess: async () => {
      setConfirmDelete(false);
      toast.success('ลบแม่แบบแล้ว');
      await client.invalidateQueries({
        queryKey: system
          ? [SYSTEM_DOCUMENT_TEMPLATES_QUERY_KEY]
          : [DOCUMENT_TEMPLATES_QUERY_KEY, user?.school_id],
      });
    },
    onError: (error) => toast.error(error.message),
  });
  const copyHref =
    createTemplatePath && template.published !== undefined
      ? `${createTemplatePath}?${system && !masterPreview ? 'copySystemTemplate' : 'copyTemplate'}=${encodeURIComponent(template.slug)}`
      : createPath && template.published !== false
        ? `${createPath}?${system ? 'systemTemplate' : 'template'}=${encodeURIComponent(template.slug)}&copy=1`
        : undefined;
  const { action } = template;
  const actions: { label: string; href: string; icon: typeof RiFileAddLine; newTab?: boolean }[] =
    action
      ? [
          { label: action.label, href: action.href, icon: action.create ? RiPencilLine : RiFileAddLine },
          { ...action.preview, icon: RiFileSearchLine },
          ...(action.create ? [{ ...action.create, icon: RiFileAddLine }] : []),
        ]
      : [
          {
            label: canEdit ? 'แก้ไขแม่แบบ' : 'ดูเอกสาร',
            icon: canEdit ? RiPencilLine : RiFileTextLine,
            href: detailPath,
          },
          {
            label: 'พรีวิวเอกสาร',
            href: masterPreview ? `${detailPath}/preview` : `${detailPath}?preview=1`,
            icon: RiFileSearchLine,
            newTab: masterPreview,
          },
          ...(copyHref ? [{ label: 'ทำสำเนาแม่แบบ', icon: RiFileCopyLine, href: copyHref }] : []),
          ...(!createPath || template.published === false
            ? []
            : [
                {
                  label: 'ใช้แม่แบบนี้',
                  icon: RiFileAddLine,
                  href: `${createPath}?${system ? 'systemTemplate' : 'template'}=${encodeURIComponent(template.slug)}`,
                },
              ]),
        ];

  return (
    <>
      <IconButton
        id={`${id}-trigger`}
        type="button"
        size="small"
        aria-label={`เมนูเพิ่มเติม ${template.name}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? id : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={
          card
            ? documentCardMenuButtonSx
            : { ...(anchor && { bgcolor: 'primary.lighter', color: 'primary.main' }) }
        }
      >
        {card ? <RemixIcon icon="eva:more-vertical-fill" width={20} /> : <RiMore2Line size={18} />}
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ list: { id, 'aria-labelledby': `${id}-trigger` } }}
      >
        {actions.map(({ label, href, icon: Icon, newTab }) => (
          <MenuItem
            key={label}
            component={RouterLink}
            href={href}
            target={newTab ? '_blank' : undefined}
            rel={newTab ? 'noopener noreferrer' : undefined}
            onClick={() => setAnchor(null)}
            sx={{ fontWeight: 'fontWeightRegular' }}
          >
            <ListItemIcon sx={{ minWidth: '28px !important' }}>
              <Icon size={18} aria-hidden />
            </ListItemIcon>
            {label}
          </MenuItem>
        ))}
        {canDelete && (
          <MenuItem
            sx={{ color: 'error.main', fontWeight: 'fontWeightRegular' }}
            onClick={() => {
              setAnchor(null);
              setConfirmDelete(true);
            }}
          >
            <ListItemIcon sx={{ minWidth: '28px !important', color: 'inherit' }}>
              <RiDeleteBinLine size={18} aria-hidden />
            </ListItemIcon>
            ลบแม่แบบ
          </MenuItem>
        )}
      </Menu>
      {canDelete && (
        <Dialog
          open={confirmDelete}
          onClose={deletion.isPending ? undefined : () => setConfirmDelete(false)}
          aria-labelledby={`${id}-delete-title`}
          aria-describedby={`${id}-delete-description`}
          fullWidth
          maxWidth="xs"
        >
          <DialogTitle id={`${id}-delete-title`}>ลบแม่แบบ</DialogTitle>
          <DialogContent id={`${id}-delete-description`}>
            ลบแม่แบบ “{template.name}” ทั้งฉบับร่างและฉบับเผยแพร่หรือไม่
          </DialogContent>
          <DialogActions>
            <Button disabled={deletion.isPending} onClick={() => setConfirmDelete(false)}>
              ยกเลิก
            </Button>
            <Button
              variant="contained"
              color="error"
              loading={deletion.isPending}
              onClick={() => deletion.mutate()}
            >
              ลบแม่แบบ
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}

function TemplateActions({
  detailBasePath,
  createPath,
  slug,
}: {
  detailBasePath: string;
  createPath: string;
  slug: string;
}) {
  const detailPath = `${detailBasePath}/${slug}`;

  return (
    <Stack
      direction="row"
      useFlexGap
      spacing={0.5}
      sx={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}
    >
      <Button component={RouterLink} href={detailPath} size="small">
        รายละเอียด
      </Button>
      <Button
        component={RouterLink}
        href={`${detailPath}?preview=1`}
        size="small"
        variant="outlined"
        sx={{ whiteSpace: 'nowrap' }}
      >
        พรีวิวเอกสาร
      </Button>
      <Button
        component={RouterLink}
        href={`${createPath}?template=${slug}`}
        size="small"
        variant="contained"
        sx={{ whiteSpace: 'nowrap' }}
      >
        ใช้แม่แบบนี้
      </Button>
    </Stack>
  );
}

type SummaryCardProps = {
  label: string;
  value: number;
  icon:
    | 'solar:documents-bold-duotone'
    | 'solar:file-text-bold-duotone'
    | 'solar:album-bold-duotone';
  color: 'primary' | 'success' | 'warning';
};

function SummaryCard({ label, value, icon, color }: SummaryCardProps) {
  return (
    <Card variant="outlined" sx={{ p: 2.5 }}>
      <Box sx={{ gap: 1.5, display: 'flex', alignItems: 'center' }}>
        <Box
          sx={{
            width: 44,
            height: 44,
            flexShrink: 0,
            display: 'grid',
            borderRadius: 1.5,
            color: `${color}.main`,
            placeItems: 'center',
            bgcolor: `${color}.lighter`,
          }}
        >
          <RemixIcon icon={icon} width={25} />
        </Box>
        <Box>
          <Typography variant="h4">{value}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {label}
          </Typography>
        </Box>
      </Box>
    </Card>
  );
}
