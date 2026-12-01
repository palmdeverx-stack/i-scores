import type { BoxProps } from '@mui/material/Box';
import type { Theme, SxProps } from '@mui/material/styles';
import type { Editor, UseEditorOptions } from '@tiptap/react';
import type { ButtonBaseProps } from '@mui/material/ButtonBase';
import type { DocumentFontFamily } from 'src/lib/document-text-format';
import type { DocumentElectronicSignatures } from 'src/lib/document-electronic-signatures';
import type {
  DocumentMargin,
  DocumentPaperSize,
  DocumentPageHeader,
  DocumentVerticalMargins,
  DocumentPaperOrientation,
  DocumentHorizontalMargins,
} from 'src/lib/document-paper';

// ----------------------------------------------------------------------

export type DocumentPageSetup = {
  orientation: DocumentPaperOrientation;
  size: DocumentPaperSize;
  color: string;
  margin: DocumentMargin;
  verticalMargins?: DocumentVerticalMargins;
  horizontalMargins?: DocumentHorizontalMargins;
};

export type EditorProps = UseEditorOptions & {
  value?: string;
  changeDelay?: number;
  error?: boolean;
  fullItem?: boolean;
  allowMedia?: boolean;
  documentFormat?: boolean;
  defaultDocumentFontFamily?: DocumentFontFamily;
  defaultDocumentFontSize?: number;
  hideDocumentRulers?: boolean;
  fitDocumentWidth?: boolean;
  inlineDocument?: boolean;
  additionalExtensions?: UseEditorOptions['extensions'];
  onDocumentDateChange?: (date: string) => void;
  documentSidebar?: React.ReactNode;
  onEditDirective?: (id: string) => void;
  canEditDirective?: (id: string) => boolean;
  documentSignatures?: DocumentElectronicSignatures;
  actionableSignatureSlots?: readonly string[];
  proposalApprovalSignatureSlot?: { key: string; index: number };
  onSignDocumentSlot?: (slot: string) => void;
  documentPage?: {
    landscape: boolean;
    size?: DocumentPaperSize;
    color?: string;
    margin: DocumentMargin;
    verticalMargins?: DocumentVerticalMargins;
    onVerticalMarginsChange?: (margins: DocumentVerticalMargins) => void;
    horizontalMargins?: DocumentHorizontalMargins;
    header?: DocumentPageHeader;
    footer?: DocumentPageHeader;
    onFooterChange?: (footer: DocumentPageHeader) => void;
    onPageSetup: (settings: DocumentPageSetup) => void;
    onHorizontalMarginsChange: (margins: DocumentHorizontalMargins) => void;
    onHeaderChange?: (header: DocumentPageHeader) => void;
    onPreview: () => void;
    onShowExample?: () => void;
  };
  className?: string;
  sx?: SxProps<Theme>;
  resetValue?: boolean;
  placeholder?: string;
  helperText?: React.ReactNode;
  onChange?: (value: string) => void;
  slotProps?: {
    wrapper?: BoxProps;
  };
  ref?: React.RefObject<HTMLDivElement | null> | React.RefCallback<HTMLDivElement | null>;
};

export type EditorToolbarProps = {
  editor: Editor;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  fullItem?: EditorProps['fullItem'];
  allowMedia?: EditorProps['allowMedia'];
};

export type EditorToolbarItemProps = ButtonBaseProps & {
  label?: string;
  active?: boolean;
  icon?: React.ReactNode;
};
