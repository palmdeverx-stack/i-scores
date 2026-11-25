'use client';

import { useMemo, useState } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';

import { paths } from 'src/routes/paths';
import { RouterLink } from 'src/routes/components';

import { RemixIcon } from 'src/components/remix-icon';
import { useTable, rowInPage, TablePaginationCustom } from 'src/components/table';

import { SCHOOL_DOCUMENT_TEMPLATES } from '../document-catalog';

// ----------------------------------------------------------------------

type PaperFilter = 'all' | 'portrait' | 'landscape';

export function DocumentListView({
  detailBasePath = paths.admin.documents.root,
  myDocumentsPath = paths.admin.documents.my,
}: {
  detailBasePath?: string;
  myDocumentsPath?: string;
}) {
  const table = useTable({ defaultRowsPerPage: 10 });
  const [search, setSearch] = useState('');
  const [paperFilter, setPaperFilter] = useState<PaperFilter>('all');

  const documents = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('th');

    return SCHOOL_DOCUMENT_TEMPLATES.filter((item) => {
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

      return matchesPaper && matchesSearch;
    });
  }, [paperFilter, search]);
  const visibleDocuments = rowInPage(documents, table.page, table.rowsPerPage);
  const portraitCount = SCHOOL_DOCUMENT_TEMPLATES.filter(
    (item) => item.paper === 'A4 แนวตั้ง'
  ).length;
  const landscapeCount = SCHOOL_DOCUMENT_TEMPLATES.length - portraitCount;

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
            ตัวอย่างเอกสาร
          </Typography>
          <Typography sx={{ mt: 1, color: 'text.secondary' }}>
            เลือกดูโครงสร้างและพรีวิว PDF ก่อนนำแม่แบบไปสร้างเป็นเอกสารของคุณ
          </Typography>
        </Box>
        <Button
          component={RouterLink}
          href={myDocumentsPath}
          variant="outlined"
          startIcon={<RemixIcon icon="solar:documents-bold-duotone" />}
        >
          เอกสารของฉัน
        </Button>
      </Box>

      <Box
        sx={{
          mb: 3,
          gap: 2,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
        }}
      >
        <SummaryCard
          label="แม่แบบทั้งหมด"
          value={SCHOOL_DOCUMENT_TEMPLATES.length}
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

      <Card variant="outlined">
        <Box
          sx={{
            gap: 2,
            p: 2.5,
            display: 'flex',
            alignItems: { xs: 'stretch', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            justifyContent: 'space-between',
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Box>
            <Typography component="h2" variant="h6">
              แม่แบบเอกสาร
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
            }}
          >
            <TextField
              size="small"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                table.onResetPage();
              }}
              placeholder="ค้นหาชื่อ รหัส หรือข้อมูลที่ใช้"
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
          </Box>
        </Box>

        <TableContainer tabIndex={0} role="region" aria-label="รายการแม่แบบเอกสาร">
          <Table aria-label="แม่แบบเอกสาร" sx={{ minWidth: 920 }}>
            <TableHead>
              <TableRow>
                <TableCell>แม่แบบเอกสาร</TableCell>
                <TableCell>รูปแบบกระดาษ</TableCell>
                <TableCell>ข้อมูลที่ใช้</TableCell>
                <TableCell align="right">การใช้งาน</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              {visibleDocuments.map((document) => {
                const detailPath = `${detailBasePath}/${document.slug}`;

                return (
                  <TableRow key={document.slug} hover sx={{ '& > *': { verticalAlign: 'top' } }}>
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
                    <TableCell>
                      <Chip size="small" variant="outlined" label={document.paper} />
                    </TableCell>
                    <TableCell sx={{ minWidth: 180, color: 'text.secondary' }}>
                      {document.source}
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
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
                          พรีวิว PDF
                        </Button>
                        <Button
                          component={RouterLink}
                          href={`${detailBasePath}/new?template=${document.slug}`}
                          size="small"
                          variant="contained"
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          ใช้แม่แบบนี้
                        </Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>

        {!documents.length && (
          <Box sx={{ py: 9, px: 2, textAlign: 'center', color: 'text.secondary' }}>
            <RemixIcon icon="solar:file-search-bold-duotone" width={48} />
            <Typography sx={{ mt: 1 }}>ไม่พบแม่แบบเอกสารที่ค้นหา</Typography>
            <Button
              color="inherit"
              onClick={() => {
                setSearch('');
                setPaperFilter('all');
                table.onResetPage();
              }}
              sx={{ mt: 1 }}
            >
              ล้างตัวกรอง
            </Button>
          </Box>
        )}

        <TablePaginationCustom
          page={table.page}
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
      </Card>
    </>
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
