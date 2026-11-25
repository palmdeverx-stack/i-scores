import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';

import { EXTERNAL_ORGANIZATION_TYPES } from 'src/lib/external-organizations';

import { Field } from 'src/components/hook-form';

import { ExternalOrganizationAddressFields } from './external-organization-address-fields';

const pair = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
};

export function ExternalOrganizationFields() {
  return (
    <Stack spacing={2} pt={1}>
      <Typography variant="subtitle2">ข้อมูลทั่วไป</Typography>
      <Field.Text name="nameTh" label="ชื่อหน่วยงาน" required />
      <Box sx={pair}>
        <Field.Text name="details.shortName" label="ชื่อย่อหน่วยงาน" />
        <Field.Select name="details.organizationType" label="ประเภทหน่วยงาน" required>
          {Object.entries(EXTERNAL_ORGANIZATION_TYPES).map(([value, label]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </Field.Select>
      </Box>
      <Divider />
      <Typography variant="subtitle2">ข้อมูลสำหรับจัดทำหนังสือ</Typography>
      <Field.Text name="details.recipientPosition" label="ตำแหน่งผู้รับหนังสือ" />
      <Field.Text name="details.department" label="ฝ่าย / กลุ่มงาน" />
      <Divider />
      <Typography variant="subtitle2">ข้อมูลติดต่อ</Typography>
      <Field.Text name="details.address" label="ที่อยู่หน่วยงาน" multiline minRows={2} />
      <Box sx={pair}>
        <ExternalOrganizationAddressFields />
        <Field.Text name="details.phone" label="เบอร์โทรศัพท์" type="tel" />
        <Field.Text name="details.email" label="อีเมลสารบรรณ" type="email" />
      </Box>
    </Stack>
  );
}
