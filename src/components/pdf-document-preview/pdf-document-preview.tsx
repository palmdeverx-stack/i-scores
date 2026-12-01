'use client';

import type { ReactNode, ReactElement, ComponentProps } from 'react';
import type { Document as RenderDocument } from '@react-pdf/renderer';

import { Page, pdfjs, Document } from 'react-pdf';
import { BlobProvider } from '@react-pdf/renderer';
import { useRef, useState, useEffect } from 'react';

import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';

import { RemixIcon, RiPrinterLine } from 'src/components/remix-icon';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

function PdfPrintButton({ url, fileName }: { url: string | null; fileName: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!url) return undefined;

    // Chromium uses the initiating tab title for the Save as PDF filename.
    const previousTitle = document.title;
    document.title = fileName;
    return () => {
      if (document.title === fileName) document.title = previousTitle;
    };
  }, [fileName, url]);

  return (
    <>
      <Button
        component="a"
        href={url ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        variant="outlined"
        disabled={!url}
        startIcon={<RiPrinterLine aria-hidden />}
        onClick={(event) => {
          const printWindow = ready ? frame.current?.contentWindow : null;
          if (!printWindow) return;

          try {
            printWindow.focus();
            printWindow.print();
            event.preventDefault();
          } catch {
            // Follow the PDF link when the embedded viewer cannot start printing.
          }
        }}
      >
        Print PDF
      </Button>
      {url && (
        <Box
          component="iframe"
          ref={frame}
          src={url}
          title="PDF สำหรับพิมพ์"
          aria-hidden
          tabIndex={-1}
          onLoad={() => setReady(true)}
          sx={{
            position: 'fixed',
            width: '1px',
            height: '1px',
            opacity: 0,
            pointerEvents: 'none',
            border: 0,
          }}
        />
      )}
    </>
  );
}

export function PdfPages({
  url,
  hidePageLabels,
  renderPageOverlay,
  loading,
}: {
  url: string;
  hidePageLabels: boolean;
  renderPageOverlay?: (page: number) => ReactNode;
  loading?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pages, setPages] = useState(0);
  const [renderedPages, setRenderedPages] = useState<Set<number>>(() => new Set());
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <Box ref={ref} sx={{ width: 1, maxWidth: '210mm', mx: 'auto' }}>
      <Document
        file={url}
        loading={loading ?? <Typography role="status">กำลังแสดงเอกสาร…</Typography>}
        error={<Alert severity="error">แสดงเอกสารไม่สำเร็จ กรุณาดาวน์โหลด PDF</Alert>}
        onLoadSuccess={({ numPages }) => setPages(numPages)}
      >
        {width > 0 &&
          Array.from({ length: pages }, (_, index) => (
            <Box
              key={index}
              aria-label={`หน้า ${index + 1} จาก ${pages}`}
              sx={{
                mb: 2.5,
                bgcolor: 'common.white',
                boxShadow: '0 4px 18px rgba(0,0,0,0.06)',
                '& canvas': { display: 'block', maxWidth: '100%', height: 'auto !important' },
              }}
            >
              {!hidePageLabels && (
                <Typography
                  variant="caption"
                  component="div"
                  sx={{
                    p: 1,
                    color: 'text.secondary',
                    bgcolor: 'background.neutral',
                    textAlign: 'center',
                  }}
                >
                  หน้า {index + 1} / {pages}
                </Typography>
              )}
              <Box sx={{ position: 'relative' }}>
                <Page
                  pageNumber={index + 1}
                  width={width}
                  devicePixelRatio={Math.max(2, window.devicePixelRatio)}
                  loading={loading}
                  onRenderSuccess={loading ? () =>
                    setRenderedPages((current) =>
                      current.has(index + 1) ? current : new Set([...current, index + 1])
                    ) : undefined}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                />
                {(!loading || renderedPages.has(index + 1)) && renderPageOverlay?.(index + 1)}
              </Box>
            </Box>
          ))}
      </Document>
    </Box>
  );
}
function PdfPreviewFrame({
  label,
  fileName,
  url,
  showPrint,
  printUrl = url,
  openInNewTab = false,
  children,
}: {
  label: string;
  fileName: string;
  url: string | null;
  showPrint?: boolean;
  printUrl?: string | null;
  openInNewTab?: boolean;
  children: ReactNode;
}) {
  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 }, bgcolor: 'background.neutral', borderRadius: 2 }}>
      <Box
        sx={{
          mb: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          flexWrap: 'wrap',
        }}
      >
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {showPrint && <PdfPrintButton fileName={fileName} key={printUrl} url={printUrl} />}
          <Button
            component="a"
            href={url ?? undefined}
            download={openInNewTab ? undefined : fileName}
            target={openInNewTab ? '_blank' : undefined}
            rel={openInNewTab ? 'noopener noreferrer' : undefined}
            variant="outlined"
            disabled={!url}
            startIcon={openInNewTab ? undefined : <RemixIcon icon="solar:download-minimalistic-bold" />}
          >
            {openInNewTab ? 'เปิด PDF' : 'ดาวน์โหลด PDF'}
          </Button>
        </Stack>
      </Box>
      {children}
    </Box>
  );
}

export function PdfFilePreview({
  url,
  fileName,
  label,
  hidePageLabels = false,
  renderPageOverlay,
  loading,
  downloadUrl = url,
  showPrint = false,
}: {
  url: string;
  fileName: string;
  label: string;
  hidePageLabels?: boolean;
  renderPageOverlay?: (page: number) => ReactNode;
  loading?: ReactNode;
  downloadUrl?: string | null;
  showPrint?: boolean;
}) {
  return (
    <PdfPreviewFrame label={label} fileName={fileName} url={downloadUrl} showPrint={showPrint} printUrl={url}>
      <PdfPages
        key={url}
        url={url}
        hidePageLabels={hidePageLabels}
        renderPageOverlay={renderPageOverlay}
        loading={loading}
      />
    </PdfPreviewFrame>
  );
}

export default function PdfDocumentPreview({
  document,
  fileName,
  label,
  hidePageLabels = false,
  showPrint = false,
  openInNewTab = false,
  loadingIndicator,
}: {
  document: ReactElement<ComponentProps<typeof RenderDocument>>;
  fileName: string;
  label: string;
  hidePageLabels?: boolean;
  showPrint?: boolean;
  openInNewTab?: boolean;
  loadingIndicator?: ReactNode;
}) {
  return (
    <BlobProvider document={document}>
      {({ url, loading, error }) => (
        <PdfPreviewFrame
          label={`A4 · ${label}`}
          fileName={fileName}
          url={loading || error ? null : url}
          showPrint={showPrint}
          openInNewTab={openInNewTab}
        >
          {error ? (
            <Alert severity="error">สร้าง PDF ไม่สำเร็จ กรุณาโหลดหน้าใหม่</Alert>
          ) : loading || !url ? (
            loadingIndicator ?? (
              <Typography role="status" sx={{ py: 8, textAlign: 'center' }}>
                กำลังสร้างเอกสาร…
              </Typography>
            )
          ) : (
            <PdfPages
              key={url}
              url={url}
              hidePageLabels={hidePageLabels}
              loading={loadingIndicator}
            />
          )}
        </PdfPreviewFrame>
      )}
    </BlobProvider>
  );
}
