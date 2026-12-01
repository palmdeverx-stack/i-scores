'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { SplashScreen } from 'src/components/loading-screen';

import { listSchools } from 'src/sections/school/school-actions';
import { MasterItemListView } from 'src/sections/master-data/components/master-item-list-view';

import {
  listDocumentTypes,
  createDocumentType,
  deleteDocumentType,
  updateDocumentType,
} from '../document-type-actions';

export function MasterDocumentTypeListView() {
  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const schools = useQuery({ queryKey: ['schools'], queryFn: listSchools });
  if (schools.isLoading) {
    return <SplashScreen role="status" aria-label="กำลังโหลดรายชื่อโรงเรียน" />;
  }

  const school = schools.data?.find(({ id }) => id === selectedSchoolId);
  const schoolPicker = (
    <TextField
      select
      label="โรงเรียน"
      size="small"
      value={school?.id ?? ''}
      disabled={schools.isPending || schools.isError}
      onChange={(event) => setSelectedSchoolId(event.target.value)}
      sx={{ minWidth: 230 }}
    >
      <MenuItem value="">เลือกโรงเรียน</MenuItem>
      {schools.data?.map(({ id, name }) => (
        <MenuItem key={id} value={id}>
          {name}
        </MenuItem>
      ))}
    </TextField>
  );

  if (!school) {
    return (
      <Container maxWidth={false} sx={{ pb: 5 }}>
        <Stack spacing={2} alignItems="flex-start">
          <Typography component="h1" variant="h3">
            ประเภทเอกสาร
          </Typography>
          {schoolPicker}
          {schools.isError && <Alert severity="error">โหลดรายชื่อโรงเรียนไม่สำเร็จ</Alert>}
        </Stack>
      </Container>
    );
  }

  return (
    <MasterItemListView
      key={school.id}
      title="ประเภทเอกสาร"
      description={school.name}
      headerActions={schoolPicker}
      itemLabel="ประเภทเอกสาร"
      showDescription
      showSourceRule
      showSortOrder={false}
      allowDeleteSystem
      queryKey={['document-types', 'master', school.id]}
      listItems={() => listDocumentTypes(school.id)}
      createItem={(input) => createDocumentType(input, school.id)}
      updateItem={(id, input) => updateDocumentType(id, input, school.id)}
      deleteItem={(id) => deleteDocumentType(id, school.id)}
    />
  );
}
