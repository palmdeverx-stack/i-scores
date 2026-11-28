'use client';

import type { Editor } from '@tiptap/react';
import type { DocumentField } from 'src/lib/document-fields';

import { useEditorState } from '@tiptap/react';
import { useQuery } from '@tanstack/react-query';
import { useState, useEffect, useEffectEvent } from 'react';

import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Popper from '@mui/material/Popper';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';

import { documentFieldPlaceholder, DOCUMENT_FIELDS_QUERY_KEY } from 'src/lib/document-fields';

import { listDocumentFields } from 'src/sections/document-master/document-field-actions';

export function DocumentFieldPicker({ editor, scope }: { editor: Editor; scope: string }) {
  const trigger = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      const { $from } = selection;
      if (!current.isFocused || !selection.empty || !$from.parent.isTextblock) return null;
      const prefix = $from.parent.textBetween(0, $from.parentOffset, '', '\ufffc');
      const match = /(?:^|[^\w.@%+-])@([^@\ufffc\n]{0,80})$/.exec(prefix);
      return match
        ? { from: $from.pos - match[1].length - 1, to: $from.pos, query: match[1] }
        : null;
    },
  });
  const [dismissed, setDismissed] = useState<typeof trigger>(null);
  const [index, setIndex] = useState(0);
  const catalog = useQuery({
    queryKey: [DOCUMENT_FIELDS_QUERY_KEY, scope, 'options'],
    queryFn: ({ signal }) => listDocumentFields(false, signal),
    enabled: Boolean(trigger),
  });
  const open = Boolean(
    trigger &&
    editor.isEditable &&
    (!dismissed ||
      dismissed.from !== trigger.from ||
      dismissed.to !== trigger.to ||
      dismissed.query !== trigger.query)
  );
  const keyword = trigger?.query.trim().toLocaleLowerCase('th') ?? '';
  const matches = (catalog.data ?? []).filter(({ label, key }) =>
    `${label} ${key}`.toLocaleLowerCase('th').includes(keyword)
  );
  const activeIndex = Math.min(index, Math.max(0, matches.length - 1));

  function insert(field: DocumentField) {
    if (
      !trigger ||
      editor.isDestroyed ||
      !editor.isEditable ||
      !editor.schema.marks.documentHeadingField
    )
      return;
    if (editor.state.doc.textBetween(trigger.from, trigger.to) !== `@${trigger.query}`) return;
    const { schema, tr, doc } = editor.state;
    const mark = schema.marks.documentHeadingField.create(field);
    const marks = mark.addToSet(doc.resolve(trigger.from + 1).marks());
    editor.view.dispatch(
      tr.replaceWith(trigger.from, trigger.to, schema.text(documentFieldPlaceholder(field.label), marks))
    );
    setIndex(0);
    editor.view.focus();
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (!open || event.isComposing) return;
    if (event.key === 'Escape') {
      setDismissed(trigger);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setIndex((activeIndex + step + matches.length) % matches.length);
    } else if (event.key === 'Enter' && matches[activeIndex]) {
      insert(matches[activeIndex]);
    } else {
      setIndex(0);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  });

  useEffect(() => {
    const dom = editor.view.dom;
    const keyDown = (event: KeyboardEvent) => handleKey(event);
    dom.addEventListener('keydown', keyDown, true);
    return () => dom.removeEventListener('keydown', keyDown, true);
  }, [editor]);

  if (!open || !trigger || editor.isDestroyed) return null;
  const anchor = {
    getBoundingClientRect: () => {
      const bounds = editor.view.coordsAtPos(trigger.from);
      return new DOMRect(bounds.left, bounds.top, 1, bounds.bottom - bounds.top);
    },
    contextElement: editor.view.dom,
  };
  return (
    <Popper
      open
      anchorEl={anchor}
      placement="bottom-start"
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
    >
      <Paper elevation={6} sx={{ minWidth: 220, maxWidth: 'min(320px, 90vw)', p: 0.5 }}>
        <Box
          role="listbox"
          aria-label="ช่องข้อมูลเอกสาร"
          sx={{ maxHeight: 280, overflowY: 'auto' }}
        >
          {matches.map((field, position) => (
            <MenuItem
              key={field.key}
              role="option"
              aria-selected={position === activeIndex}
              selected={position === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(field)}
              sx={{ whiteSpace: 'normal' }}
            >
              {field.label}
            </MenuItem>
          ))}
          {!matches.length && (
            <Typography variant="body2" sx={{ p: 1 }}>
              {catalog.isError
                ? 'โหลดช่องข้อมูลไม่สำเร็จ'
                : catalog.isFetching
                  ? 'กำลังโหลด…'
                  : 'ไม่พบช่องข้อมูล'}
            </Typography>
          )}
        </Box>
      </Paper>
    </Popper>
  );
}
