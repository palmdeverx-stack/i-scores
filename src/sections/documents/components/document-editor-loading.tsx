import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Skeleton from '@mui/material/Skeleton';

export function DocumentEditorLoading({ showHeading = false }: { showHeading?: boolean }) {
  return (
    <Box role="status" aria-label="กำลังโหลดตัวแก้ไขเอกสาร" aria-busy="true">
      {showHeading && (
        <Box sx={{ mb: 3, pl: 5 }}>
          <Skeleton variant="text" sx={{ fontSize: '2rem', width: 'min(100%, 16rem)' }} />
          <Skeleton variant="text" width={120} />
        </Box>
      )}
      <Card variant="outlined" sx={{ p: 1.5 }}>
        <Skeleton variant="rounded" height={76} />
        <Box sx={{ mt: 1, p: { xs: 2, sm: 4 }, bgcolor: 'background.neutral' }}>
          <Skeleton
            variant="rectangular"
            sx={{ mx: 'auto', width: '100%', maxWidth: '21cm', height: 'min(60vh, 36rem)' }}
          />
        </Box>
      </Card>
    </Box>
  );
}
