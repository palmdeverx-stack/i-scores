import type { Editor } from '@tiptap/react';
import type { EditorProps } from '../types';

import { useId, useState } from 'react';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';

import {
  RiBold,
  RiText,
  RiOmega,
  RiItalic,
  RiTextWrap,
  RiUnderline,
  RiSeparator,
  RiTableLine,
  RiImageLine,
  RiLayoutLine,
  RiAlignCenter,
  RiFormatClear,
  RiRestartLine,
  RiKeyboardLine,
  RiFileTextLine,
  RiFileList3Line,
  RiPageSeparator,
  RiFileSearchLine,
  RiFullscreenLine,
  RiArrowGoBackLine,
  RiArrowRightSLine,
  RiLayoutBottomLine,
  RiFullscreenExitLine,
  RiArrowGoForwardLine,
  RiMergeCellsHorizontal,
  RiSplitCellsHorizontal,
} from 'src/components/remix-icon';

import { DocumentImageDialog } from './document-image-dialog';
import { DocumentTablePicker } from './document-table-picker';
import { DocumentPageSetupDialog } from './document-page-setup-dialog';

type EditorMenu = 'file' | 'edit' | 'view' | 'insert' | 'format' | 'tools' | 'help';
type MenuAction = { label: string; run: () => void; disabled?: boolean; icon?: React.ReactNode };

const MENU_LABELS: Record<EditorMenu, string> = {
  file: 'ไฟล์',
  edit: 'แก้ไข',
  view: 'ดู',
  insert: 'แทรก',
  format: 'รูปแบบ',
  tools: 'เครื่องมือ',
  help: 'ความช่วยเหลือ',
};

const menuTextSx = {
  '& .MuiMenuItem-root, & .MuiListItemText-primary': { fontWeight: 'fontWeightRegular' },
};

export function DocumentMenuBar({
  editor,
  fullscreen,
  onToggleFullscreen,
  onResetZoom,
  onPreview,
  onEditFooter,
  documentPage,
  allowImageUpload = false,
}: {
  editor: Editor;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onResetZoom: () => void;
  onPreview?: () => void;
  onEditFooter?: () => void;
  documentPage?: EditorProps['documentPage'];
  allowImageUpload?: boolean;
}) {
  const id = useId();
  const [activeMenu, setActiveMenu] = useState<{ name: EditorMenu; anchor: HTMLElement } | null>(
    null
  );
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [dialog, setDialog] = useState<'count' | 'shortcuts' | 'symbols' | null>(null);
  const [pageSetupTrigger, setPageSetupTrigger] = useState<HTMLElement | null>(null);
  const [tableAnchor, setTableAnchor] = useState<HTMLElement | null>(null);
  const chain = () => editor.chain().focus();
  const paragraphType = editor.isActive('heading') ? 'heading' : 'paragraph';
  const pageBreakBefore = editor.getAttributes(paragraphType).pageBreakBefore === true;

  const actions: Record<EditorMenu, MenuAction[]> = {
    file: [
      {
        label: 'พรีวิวเอกสาร',
        icon: <RiFileSearchLine size={18} />,
        run: () => onPreview?.(),
        disabled: !onPreview,
      },
    ],
    edit: [
      {
        label: 'เลิกทำ',
        icon: <RiArrowGoBackLine size={18} />,
        run: () => chain().undo().run(),
        disabled: !editor.can().undo(),
      },
      {
        label: 'ทำซ้ำ',
        icon: <RiArrowGoForwardLine size={18} />,
        run: () => chain().redo().run(),
        disabled: !editor.can().redo(),
      },
      {
        label: 'เลือกทั้งหมด',
        icon: <RiFileList3Line size={18} />,
        run: () => chain().selectAll().run(),
      },
    ],
    view: [
      {
        label: fullscreen ? 'ออกจากเต็มจอ' : 'เต็มจอ',
        icon: fullscreen ? <RiFullscreenExitLine size={18} /> : <RiFullscreenLine size={18} />,
        run: onToggleFullscreen,
      },
      { label: 'ซูมกลับเป็น 100%', icon: <RiRestartLine size={18} />, run: onResetZoom },
    ],
    insert: [
      ...(allowImageUpload && editor.schema.nodes.image
        ? [
            {
              label: 'รูปภาพ',
              icon: <RiImageLine size={18} />,
              run: () => setImageDialogOpen(true),
            },
          ]
        : []),
      ...(onEditFooter
        ? [{ label: 'แก้ไขส่วนท้าย', icon: <RiLayoutBottomLine size={18} />, run: onEditFooter }]
        : []),
      ...(editor.isActive('table')
        ? [
            {
              label: 'รวมเซลล์',
              icon: <RiMergeCellsHorizontal size={18} />,
              run: () => chain().mergeCells().run(),
              disabled: !editor.can().mergeCells(),
            },
            {
              label: 'แยกเซลล์',
              icon: <RiSplitCellsHorizontal size={18} />,
              run: () => chain().splitCell().run(),
              disabled: !editor.can().splitCell(),
            },
          ]
        : []),
      {
        label: 'เส้นคั่นแนวนอน',
        icon: <RiSeparator size={18} />,
        run: () => chain().setHorizontalRule().run(),
      },
      {
        label: 'ขึ้นบรรทัดใหม่',
        icon: <RiTextWrap size={18} />,
        run: () => chain().setHardBreak().run(),
      },
      {
        label: pageBreakBefore ? 'ลบตัวแบ่งหน้าก่อนย่อหน้า' : 'ขึ้นหน้าใหม่ก่อนย่อหน้า',
        icon: <RiPageSeparator size={18} />,
        run: () =>
          chain()
            .updateAttributes('paragraph', { pageBreakBefore: !pageBreakBefore })
            .updateAttributes('heading', { pageBreakBefore: !pageBreakBefore })
            .run(),
      },
      { label: 'สัญลักษณ์', icon: <RiOmega size={18} />, run: () => setDialog('symbols') },
    ],
    format: [
      { label: 'ตัวหนา', icon: <RiBold size={18} />, run: () => chain().toggleBold().run() },
      { label: 'ตัวเอียง', icon: <RiItalic size={18} />, run: () => chain().toggleItalic().run() },
      {
        label: 'ขีดเส้นใต้',
        icon: <RiUnderline size={18} />,
        run: () => chain().toggleUnderline().run(),
      },
      {
        label: 'จัดข้อความกึ่งกลาง',
        icon: <RiAlignCenter size={18} />,
        run: () => chain().setTextAlign('center').run(),
      },
      {
        label: 'ล้างรูปแบบ',
        icon: <RiFormatClear size={18} />,
        run: () => chain().clearNodes().unsetAllMarks().run(),
      },
    ],
    tools: [
      { label: 'นับคำและตัวอักษร', icon: <RiText size={18} />, run: () => setDialog('count') },
    ],
    help: [
      ...(documentPage?.onShowExample
        ? [
            {
              label: 'เอกสารตัวอย่าง',
              icon: <RiFileTextLine size={18} />,
              run: documentPage.onShowExample,
            },
          ]
        : []),
      {
        label: 'แป้นพิมพ์ลัด',
        icon: <RiKeyboardLine size={18} />,
        run: () => setDialog('shortcuts'),
      },
    ],
  };
  const text = dialog === 'count' ? editor.getText() : '';
  const wordCount =
    dialog === 'count'
      ? Array.from(new Intl.Segmenter('th', { granularity: 'word' }).segment(text)).filter(
          (part) => part.isWordLike
        ).length
      : 0;

  return (
    <>
      <Box
        role="group"
        aria-label="เมนูแก้ไขเอกสาร"
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          px: 0.75,
          py: 0.25,
          gap: 0.25,
          borderBottom: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        {(Object.keys(MENU_LABELS) as EditorMenu[]).map((name) => (
          <Button
            key={name}
            id={`${id}-${name}`}
            type="button"
            size="small"
            color="inherit"
            aria-haspopup="menu"
            aria-controls={activeMenu?.name === name ? id : undefined}
            aria-expanded={activeMenu?.name === name ? true : undefined}
            onClick={(event) => setActiveMenu({ name, anchor: event.currentTarget })}
            sx={{ minWidth: 0, px: 0.875, fontWeight: 'fontWeightMedium' }}
          >
            {MENU_LABELS[name]}
          </Button>
        ))}
      </Box>
      <Menu
        anchorEl={activeMenu?.anchor}
        open={Boolean(activeMenu)}
        disableRestoreFocus
        onClose={() => {
          activeMenu?.anchor.focus();
          setActiveMenu(null);
        }}
        slotProps={{
          list: {
            id,
            'aria-labelledby': activeMenu ? `${id}-${activeMenu.name}` : undefined,
            sx: {
              ...menuTextSx,
              ...(activeMenu?.name === 'edit' && { '& .MuiListItemIcon-root': { minWidth: 30 } }),
            },
          },
        }}
      >
        {activeMenu?.name === 'insert' && (
          <MenuItem
            aria-haspopup="dialog"
            aria-expanded={Boolean(tableAnchor)}
            onClick={(event) => setTableAnchor(event.currentTarget)}
          >
            <ListItemIcon>
              <RiTableLine size={18} />
            </ListItemIcon>
            <ListItemText>ตาราง</ListItemText>
            <RiArrowRightSLine size={18} />
          </MenuItem>
        )}
        {activeMenu &&
          actions[activeMenu.name].map(({ label, run, disabled, icon }) => (
            <MenuItem
              key={label}
              disabled={disabled}
              onClick={() => {
                setActiveMenu(null);
                run();
              }}
            >
              {icon && <ListItemIcon>{icon}</ListItemIcon>}
              <ListItemText>{label}</ListItemText>
            </MenuItem>
          ))}
        {activeMenu?.name === 'edit' && documentPage && (
          <MenuItem
            aria-haspopup="dialog"
            onClick={() => {
              setPageSetupTrigger(activeMenu.anchor);
              setActiveMenu(null);
            }}
          >
            <ListItemIcon>
              <RiLayoutLine size={18} />
            </ListItemIcon>
            <ListItemText>การตั้งค่าหน้ากระดาษ</ListItemText>
          </MenuItem>
        )}
      </Menu>
      {documentPage && pageSetupTrigger && (
        <DocumentPageSetupDialog
          page={documentPage}
          onClose={() => {
            setPageSetupTrigger(null);
            requestAnimationFrame(() => pageSetupTrigger.focus());
          }}
        />
      )}
      {imageDialogOpen && (
        <DocumentImageDialog editor={editor} onClose={() => setImageDialogOpen(false)} />
      )}
      {tableAnchor && (
        <DocumentTablePicker
          anchor={tableAnchor}
          onClose={() => setTableAnchor(null)}
          onSelect={(rows, columns) => {
            setTableAnchor(null);
            setActiveMenu(null);
            chain().insertTable({ rows, cols: columns, withHeaderRow: false }).run();
          }}
        />
      )}
      <Dialog open={Boolean(dialog)} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>
          {dialog === 'count'
            ? 'นับคำและตัวอักษร'
            : dialog === 'symbols'
              ? 'แทรกสัญลักษณ์'
              : 'แป้นพิมพ์ลัด'}
        </DialogTitle>
        <DialogContent>
          {dialog === 'count' && (
            <>
              <Typography>จำนวนคำ {wordCount.toLocaleString('th-TH')}</Typography>
              <Typography>
                จำนวนตัวอักษร {Array.from(text).length.toLocaleString('th-TH')}
              </Typography>
            </>
          )}
          {dialog === 'symbols' && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {['•', '§', '¶', '°', '×', '÷', '–', '“', '”', '©', '®', '™'].map((symbol) => (
                <Button
                  key={symbol}
                  type="button"
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    setDialog(null);
                    chain().insertContent(symbol).run();
                  }}
                  sx={{ minWidth: 36 }}
                >
                  {symbol}
                </Button>
              ))}
            </Box>
          )}
          {dialog === 'shortcuts' && (
            <>
              <Typography variant="body2">ตัวหนา Ctrl/⌘ + B</Typography>
              <Typography variant="body2">ตัวเอียง Ctrl/⌘ + I</Typography>
              <Typography variant="body2">ขีดเส้นใต้ Ctrl/⌘ + U</Typography>
              <Typography variant="body2">เลิกทำ Ctrl/⌘ + Z</Typography>
              <Typography variant="body2">ขึ้นบรรทัดใหม่ Shift + Enter</Typography>
              <Typography variant="body2">
                Tab เว้นระยะ 1 ซม. ในข้อความ หรือไปเซลล์ถัดไปในตาราง
              </Typography>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={() => setDialog(null)}>
            ปิด
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
