import type { FileUploadType } from '../types';

import { mergeClasses } from 'minimal-shared/utils';

import Box from '@mui/material/Box';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

import { fData } from 'src/utils/format-number';

import { uploadClasses } from '../classes';
import { getFileIcon, getFileMeta, useFilePreview } from '../../file-thumbnail';

// ----------------------------------------------------------------------

export type SingleFilePreviewProps = React.ComponentProps<typeof PreviewRoot> & {
  file: FileUploadType;
  showImage?: boolean;
};

export function SingleFilePreview({
  sx,
  file,
  className,
  showImage = true,
  ...other
}: SingleFilePreviewProps) {
  const fileMeta = getFileMeta(file);
  const { previewUrl } = useFilePreview(showImage ? file : null);

  if (!showImage) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: 1, minWidth: 0 }}>
        <Box
          component="img"
          src={getFileIcon(fileMeta.format)}
          alt=""
          sx={{ width: 32, height: 32, flexShrink: 0 }}
        />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>
            {fileMeta.name}
          </Typography>
          {fileMeta.size > 0 && (
            <Typography variant="caption" color="text.secondary">
              {fData(fileMeta.size)}
            </Typography>
          )}
        </Box>
      </Box>
    );
  }

  return (
    <PreviewRoot
      className={mergeClasses([uploadClasses.preview.single, className])}
      sx={sx}
      {...other}
    >
      {previewUrl && <PreviewImage alt={fileMeta.name} src={previewUrl} />}
    </PreviewRoot>
  );
}

// ----------------------------------------------------------------------

const PreviewRoot = styled('div')(({ theme }) => ({
  top: 0,
  left: 0,
  width: '100%',
  height: '100%',
  position: 'absolute',
  borderRadius: 'inherit',
  padding: theme.spacing(1),
}));

const PreviewImage = styled('img')({
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  borderRadius: 'inherit',
});
