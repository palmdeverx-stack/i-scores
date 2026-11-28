import type { UploadProps } from '../types';

import { useDropzone } from 'react-dropzone';
import { mergeClasses } from 'minimal-shared/utils';
import { Trans, useTranslation } from 'react-i18next';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormHelperText from '@mui/material/FormHelperText';
import CircularProgress from '@mui/material/CircularProgress';

import { UploadIllustration } from 'src/assets/illustrations';

import { uploadClasses } from '../classes';
import { RemixIcon } from '../../remix-icon';
import { getFileMeta } from '../../file-thumbnail';
import { RejectedFiles } from '../components/rejected-files';
import { MultiFilePreview } from '../components/multi-file-preview';
import { SingleFilePreview } from '../components/single-file-preview';
import { UploadArea, DeleteButton, UploadWrapper, PlaceholderContainer } from './styles';

// ----------------------------------------------------------------------

export function Upload({
  sx,
  value,
  error,
  disabled,
  onDelete,
  onUpload,
  onRemove,
  className,
  placeholder,
  helperText,
  onRemoveAll,
  slotProps,
  loading = false,
  multiple = false,
  hideFilesRejected = false,
  previewOrientation = 'horizontal',
  ...dropzoneOptions
}: UploadProps) {
  const { t } = useTranslation('common');
  const canSelectMultiple = multiple && dropzoneOptions.maxFiles !== 1;
  const { getRootProps, getInputProps, isDragActive, isDragReject, fileRejections } = useDropzone({
    multiple: canSelectMultiple,
    disabled,
    ...dropzoneOptions,
  });

  const isSingleFileSelected = !multiple && !!value && !Array.isArray(value);
  const fileMeta = isSingleFileSelected ? getFileMeta(value) : null;
  const showSingleImage =
    fileMeta?.format === 'image' || (typeof value === 'string' && fileMeta?.format === 'unknown');
  const compactPreview = isSingleFileSelected && !showSingleImage;
  const hasMultiFilesSelected = multiple && Array.isArray(value) && value.length > 0;
  const hasError = isDragReject || !!error;
  const showFilesRejected = !hideFilesRejected && fileRejections.length > 0;

  const renderPlaceholder = () =>
    placeholder ?? (
      <PlaceholderContainer className={uploadClasses.placeholder.root}>
        <UploadIllustration hideBackground sx={{ width: 200 }} />
        <div className={uploadClasses.placeholder.content}>
          <div className={uploadClasses.placeholder.title}>
            {t(canSelectMultiple ? 'upload.multipleTitle' : 'upload.singleTitle')}
          </div>
          <div className={uploadClasses.placeholder.description}>
            <Trans
              t={t}
              i18nKey={
                canSelectMultiple ? 'upload.multipleDescription' : 'upload.singleDescription'
              }
              components={{ browse: <span /> }}
            />
          </div>
        </div>
      </PlaceholderContainer>
    );

  const renderSingleFileLoading = () =>
    loading &&
    !multiple && (
      <CircularProgress
        size={26}
        color="primary"
        sx={{ zIndex: 9, right: 16, bottom: 16, position: 'absolute' }}
      />
    );

  const renderSingleFilePreview = () =>
    isSingleFileSelected && <SingleFilePreview file={value} showImage={showSingleImage} />;

  const renderMultiFilesPreview = () =>
    hasMultiFilesSelected && (
      <>
        <Box sx={{ my: 3 }}>
          <MultiFilePreview
            files={value}
            onRemove={onRemove}
            orientation={previewOrientation}
            {...slotProps?.multiPreview}
          />
        </Box>

        {(onRemoveAll || onUpload) && (
          <Box sx={{ gap: 1.5, display: 'flex', justifyContent: 'flex-end' }}>
            {onRemoveAll && (
              <Button size="small" variant="outlined" color="inherit" onClick={onRemoveAll}>
                {t('upload.removeAll')}
              </Button>
            )}
            {onUpload && (
              <Button
                size="small"
                variant="contained"
                onClick={onUpload}
                startIcon={<RemixIcon icon="eva:cloud-upload-fill" />}
                loading={loading && multiple}
                loadingPosition="start"
              >
                {t(loading && multiple ? 'upload.uploading' : 'upload.upload')}
              </Button>
            )}
          </Box>
        )}
      </>
    );

  return (
    <UploadWrapper {...slotProps?.wrapper} className={uploadClasses.wrapper}>
      <UploadArea
        {...getRootProps()}
        className={mergeClasses([uploadClasses.default, className], {
          [uploadClasses.state.dragActive]: isDragActive,
          [uploadClasses.state.disabled]: disabled,
          [uploadClasses.state.error]: hasError,
        })}
        sx={[
          compactPreview && {
            justifyContent: 'flex-start',
            minHeight: 64,
            p: 1.5,
            pr: onDelete ? 7 : 1.5,
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        <input {...getInputProps()} />
        {isSingleFileSelected ? renderSingleFilePreview() : renderPlaceholder()}
      </UploadArea>

      {isSingleFileSelected && onDelete && (
        <DeleteButton
          size="small"
          disabled={disabled || loading}
          aria-label={t('documentAttachments.remove', { name: fileMeta?.name })}
          onClick={onDelete}
          sx={compactPreview ? { top: 12, right: 12 } : undefined}
        >
          <RemixIcon icon="mingcute:close-line" width={16} />
        </DeleteButton>
      )}

      {helperText && <FormHelperText error={!!error}>{helperText}</FormHelperText>}
      {showFilesRejected && <RejectedFiles files={fileRejections} {...slotProps?.rejectedFiles} />}

      {renderSingleFileLoading()}
      {renderMultiFilesPreview()}
    </UploadWrapper>
  );
}
