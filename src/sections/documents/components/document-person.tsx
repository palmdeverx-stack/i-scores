import Box from '@mui/material/Box';
import Avatar from '@mui/material/Avatar';
import Typography from '@mui/material/Typography';

export const documentPersonCardSx = {
  gridColumn: '1 / -1',
  minWidth: 0,
  p: 1,
  border: 1,
  borderColor: 'divider',
  borderRadius: 1,
} as const;

export function DocumentPerson({
  name,
  description,
  descriptionColor = 'text.secondary',
  avatarUrl,
}: {
  name: string;
  description: string;
  descriptionColor?: string;
  avatarUrl?: string | null;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
      <Avatar
        src={avatarUrl || undefined}
        alt=""
        aria-hidden
        slotProps={{ img: { loading: 'lazy', referrerPolicy: 'no-referrer' } }}
        sx={{ width: 28, height: 28, '& .MuiAvatar-fallback': { width: 17, height: 17 } }}
      />
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography variant="subtitle2">{name}</Typography>
        <Typography variant="caption" component="div" color={descriptionColor}>
          {description}
        </Typography>
      </Box>
    </Box>
  );
}
