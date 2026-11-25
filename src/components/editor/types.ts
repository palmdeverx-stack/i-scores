import type { BoxProps } from '@mui/material/Box';
import type { Theme, SxProps } from '@mui/material/styles';
import type { Editor, UseEditorOptions } from '@tiptap/react';
import type { ButtonBaseProps } from '@mui/material/ButtonBase';
import type {
  DocumentMargin,
  DocumentPageHeader,
  DocumentVerticalMargins,
  DocumentHorizontalMargins,
} from 'src/lib/document-paper';

// ----------------------------------------------------------------------

export type EditorProps = UseEditorOptions & {
  value?: string;
  changeDelay?: number;
  error?: boolean;
  fullItem?: boolean;
  allowMedia?: boolean;
  documentFormat?: boolean;
  documentPage?: {
    landscape: boolean;
    margin: DocumentMargin;
    verticalMargins?: DocumentVerticalMargins;
    onVerticalMarginsChange?: (margins: DocumentVerticalMargins) => void;
    horizontalMargins?: DocumentHorizontalMargins;
    header?: DocumentPageHeader;
    onMarginChange: (margin: DocumentMargin) => void;
    onHorizontalMarginsChange: (margins: DocumentHorizontalMargins) => void;
    onHeaderChange?: (header: DocumentPageHeader) => void;
    onPreview: () => void;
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
