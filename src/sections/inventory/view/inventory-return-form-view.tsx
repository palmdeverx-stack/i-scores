'use client';

import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { useRouter, useSearchParams } from 'src/routes/hooks';

import { BackButton } from 'src/components/back-button/back-button';

import { useAuthContext } from 'src/auth/hooks';

import { InventoryReturnForm } from '../components/inventory-return-form';

export function InventoryReturnFormView() {
  const { user } = useAuthContext();
  const router = useRouter();
  const params = useSearchParams();
  const root = user?.role === 'school_admin' ? '/admin/inventory' : '/teacher/inventory';
  const back = `${root}/returns`;
  return (
    <Container maxWidth="lg" sx={{ pb: 6 }}>
      <BackButton href={back} label="กลับรายการรับคืน" sx={{ mb: 2 }} />
      <Typography variant="h3" component="h1" sx={{ mb: 3 }}>
        สร้างใบรับคืนวัสดุ / ครุภัณฑ์
      </Typography>
      <InventoryReturnForm
        initialKind={params.get('kind') === 'equipment' ? 'equipment' : 'material'}
        initialSource={params.get('source') ?? ''}
        initialAsset={params.get('asset') ?? ''}
        onCancel={() => router.push(back)}
        onSaved={() => router.push(back)}
      />
    </Container>
  );
}
