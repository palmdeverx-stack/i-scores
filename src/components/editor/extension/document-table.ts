import type { Node } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import type { DocumentTableEdge, DocumentTableCellFormat } from 'src/lib/document-table';

import { Extension } from '@tiptap/react';
import { Plugin } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { TableView } from '@tiptap/extension-table';
import { TableMap, inSameTable, CellSelection } from '@tiptap/pm/tables';

import {
  readTableEdge,
  readPp5TableKey,
  readTableRowHeight,
  PP5_TABLE_ATTRIBUTE,
  readTableCellFormat,
  MIN_DOCUMENT_TABLE_ROW_HEIGHT,
  MAX_DOCUMENT_TABLE_ROW_HEIGHT,
  DOCUMENT_TABLE_EDGE_ATTRIBUTES,
  DOCUMENT_TABLE_CELL_ATTRIBUTES,
  DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE,
} from 'src/lib/document-table';

import { readEditorPageRects } from './document-pagination';

let nextRowResizeId = 0;

function trackTableCellDrag(view: EditorView) {
  const { dom } = view;
  const document = dom.ownerDocument;
  let anchor: HTMLElement | null = null;
  let pointerId: number | null = null;
  let selectingCells = false;

  function cellAt(target: EventTarget | null) {
    if (!(target instanceof Element)) return null;
    const cell = target.closest<HTMLElement>('td, th');
    return cell && dom.contains(cell) && !cell.closest('.document-page-spacer') ? cell : null;
  }

  function resolveCell(cell: HTMLElement) {
    const position = view.posAtDOM(cell, 0) - 1;
    const node = view.state.doc.nodeAt(position);
    return node && ['cell', 'header_cell'].includes(node.type.spec.tableRole)
      ? view.state.doc.resolve(position)
      : null;
  }

  function suppressNativeSelection(event: Event) {
    if (selectingCells) event.preventDefault();
  }

  function stop() {
    anchor = null;
    pointerId = null;
    selectingCells = false;
    document.removeEventListener('pointermove', move, true);
    document.removeEventListener('pointerup', finish, true);
    document.removeEventListener('pointercancel', finish, true);
    document.removeEventListener('mousemove', suppressNativeSelection, true);
    document.removeEventListener('selectstart', suppressNativeSelection, true);
  }

  function finish(event: PointerEvent) {
    if (event.pointerId === pointerId) stop();
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== pointerId || !anchor) return;
    // eslint-disable-next-line no-bitwise -- PointerEvent.buttons uses a bitmask.
    const primaryButtonDown = (event.buttons & 1) !== 0;
    if (view.isDestroyed || !view.editable || !primaryButtonDown || !dom.contains(anchor)) {
      stop();
      return;
    }

    const head = cellAt(document.elementFromPoint(event.clientX, event.clientY));
    if (!head || (!selectingCells && head === anchor)) return;
    const from = resolveCell(anchor);
    const to = resolveCell(head);
    if (!from || !to || !inSameTable(from, to)) return;

    selectingCells = true;
    event.preventDefault();
    const selection = new CellSelection(from, to);
    if (!view.state.selection.eq(selection)) {
      view.dispatch(view.state.tr.setSelection(selection));
    }
  }

  function start(event: PointerEvent) {
    if (
      !view.editable || event.defaultPrevented || !event.isPrimary || event.button !== 0 ||
      event.pointerType === 'touch' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey
    ) return;
    if (event.target instanceof Element && event.target.closest('button, [contenteditable="false"]')) {
      return;
    }

    const cell = cellAt(event.target);
    if (!cell) return;
    stop();
    anchor = cell;
    pointerId = event.pointerId;
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', finish, true);
    document.addEventListener('pointercancel', finish, true);
    document.addEventListener('mousemove', suppressNativeSelection, true);
    document.addEventListener('selectstart', suppressNativeSelection, true);
  }

  dom.addEventListener('pointerdown', start);
  return {
    destroy() {
      stop();
      dom.removeEventListener('pointerdown', start);
    },
  };
}

export const DocumentTableEdges = Extension.create({
  name: 'documentTableEdges',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        view: trackTableCellDrag,
        appendTransaction(transactions, _previous, state) {
          if (!transactions.some((transaction) => transaction.docChanged)) return null;

          const mapping = new Mapping();
          transactions.forEach((transaction) => mapping.appendMapping(transaction.mapping));
          const previousPositions = mapping.invert();
          const update = state.tr;
          state.doc.descendants((table, tablePosition) => {
            if (table.type.spec.tableRole !== 'table') return true;
            if (previousPositions.mapResult(tablePosition, 1).deleted) return false;

            const tableStart = tablePosition + 1;
            const insertedRows: boolean[] = [];
            table.forEach((_, offset) => {
              insertedRows.push(previousPositions.mapResult(tableStart + offset, 1).deleted);
            });
            if (!insertedRows.some(Boolean)) return false;

            const map = TableMap.get(table);
            table.forEach((row, rowOffset, rowIndex) => {
              if (!insertedRows[rowIndex]) return;
              const before = insertedRows.lastIndexOf(false, rowIndex - 1);
              const after = insertedRows.indexOf(false, rowIndex + 1);
              const referenceRow = rowIndex > 0 && before >= 0 ? before : after;
              if (referenceRow < 0) return;

              row.forEach((cell, cellOffset) => {
                const offset = rowOffset + 1 + cellOffset;
                const positionInTable = map.map.indexOf(offset);
                if (positionInTable < 0) return;
                const column = positionInTable % map.width;
                const reference = table.nodeAt(map.map[referenceRow * map.width + column]);
                if (!reference) return;

                const attrs = { ...cell.attrs };
                const keys = ['cellBorderColor', 'cellBorderWidth', 'cellBorderStyle'];
                if (reference.attrs.cellBorderWidth === 0) keys.push('cellFill');
                for (const key of keys) {
                  if (attrs[key] == null && reference.attrs[key] != null) {
                    attrs[key] = reference.attrs[key];
                  }
                }
                if (keys.some((key) => attrs[key] !== cell.attrs[key])) {
                  update.setNodeMarkup(tableStart + offset, undefined, attrs);
                }
              });
            });
            return false;
          });
          return update.docChanged ? update : null;
        },
      }),
    ];
  },
  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: {
          pp5TableKey: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              readPp5TableKey(element.getAttribute(PP5_TABLE_ATTRIBUTE)),
            renderHTML: ({ pp5TableKey }) => {
              const key = readPp5TableKey(pp5TableKey);
              return key ? { [PP5_TABLE_ATTRIBUTE]: key } : {};
            },
          },
          ...Object.fromEntries(
            Object.entries(DOCUMENT_TABLE_EDGE_ATTRIBUTES).map(([edge, attribute]) => [
              edge === 'left' ? 'leftEdge' : 'rightEdge',
              {
                default: 0,
                parseHTML: (element: HTMLElement) => readTableEdge(element.getAttribute(attribute)),
                renderHTML: (attrs: Record<string, unknown>) => {
                  const value = readTableEdge(
                    String(attrs[edge === 'left' ? 'leftEdge' : 'rightEdge'])
                  );
                  return value
                    ? { [attribute]: value, style: `--document-table-${edge}:${value}px` }
                    : {};
                },
              },
            ])
          ),
        },
      },
      {
        types: ['tableRow'],
        attributes: {
          rowHeight: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              readTableRowHeight(element.getAttribute(DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE)) ?? null,
            renderHTML: ({ rowHeight }) => {
              const height = readTableRowHeight(String(rowHeight));
              return height
                ? { [DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE]: height, style: `height:${height}px` }
                : {};
            },
          },
        },
      },
      {
        types: ['tableCell', 'tableHeader'],
        attributes: Object.fromEntries(
          (
            Object.entries(DOCUMENT_TABLE_CELL_ATTRIBUTES) as [DocumentTableCellFormat, string][]
          ).map(([name, attribute]) => [
            name,
            {
              default: null,
              parseHTML: (element: HTMLElement) =>
                readTableCellFormat(name, element.getAttribute(attribute)) ?? null,
              renderHTML: (attrs: Record<string, unknown>) => {
                const value = readTableCellFormat(name, String(attrs[name] ?? ''));
                return value === undefined
                  ? {}
                  : {
                      [attribute]: value,
                      style: `--document-${attribute.slice(5)}:${value}${name === 'cellBorderWidth' ? 'px' : ''}`,
                    };
              },
            },
          ])
        ),
      },
    ];
  },
});

export class DocumentTableView extends TableView {
  private view: EditorView;
  private observer: ResizeObserver;
  private draggingEdge = false;
  private rowResizeCleanup?: () => void;

  constructor(node: Node, cellMinWidth: number, view: EditorView) {
    super(node, cellMinWidth);
    this.view = view;
    this.dom.classList.add('document-table');
    const viewport = this.dom.ownerDocument.createElement('div');
    viewport.className = 'document-table-viewport';
    this.dom.prepend(viewport);
    viewport.append(this.table);
    this.table.addEventListener('pointermove', (event) => {
      this.dom.classList.toggle(
        'document-table-row-resize',
        Boolean(this.rowResizeCleanup || this.getRowResizeTarget(event))
      );
    });
    this.table.addEventListener('pointerleave', () => {
      if (!this.rowResizeCleanup) this.dom.classList.remove('document-table-row-resize');
    });
    this.table.addEventListener('pointerdown', (event) => this.dragRow(event), true);
    this.applyEdges();
    this.observer = new ResizeObserver(() => {
      if (!this.draggingEdge) this.applyEdges();
    });
    this.observer.observe(this.dom);
    for (const side of ['left', 'right'] as const) {
      const handle = this.dom.ownerDocument.createElement('button');
      handle.type = 'button';
      handle.contentEditable = 'false';
      handle.dataset.documentTableEdge = side;
      handle.setAttribute(
        'aria-label',
        side === 'left' ? 'ปรับขอบซ้ายของตาราง' : 'ปรับขอบขวาของตาราง'
      );
      handle.title = handle.getAttribute('aria-label') ?? '';
      handle.addEventListener('pointerdown', (event) => this.dragEdge(event, handle, side));
      handle.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const edge = side === 'left' ? 'leftEdge' : 'rightEdge';
        const widths = this.measureColumnWidths();
        const base = Number(this.node.attrs[edge]);
        this.commitEdge(
          side,
          this.limitEdge(
            side,
            base + direction * (side === 'left' ? 1 : -1) * (event.shiftKey ? 10 : 2),
            widths
          ),
          widths
        );
      });
      this.dom.append(handle);
    }
  }

  override update(node: Node) {
    if (!super.update(node)) return false;
    this.applyEdges();
    return true;
  }

  destroy() {
    this.observer.disconnect();
    this.rowResizeCleanup?.();
  }

  stopEvent(event: Event) {
    return (
      event.target instanceof HTMLElement &&
      Boolean(event.target.closest('[data-document-table-edge]'))
    );
  }

  private getRowResizeTarget(event: PointerEvent) {
    if (!this.view.editable) return null;
    const table = this.table.getBoundingClientRect();
    if (event.clientX < table.left || event.clientX > table.right) return null;

    return (
      Array.from(this.contentDOM.rows).find(
        (row) =>
          !row.classList.contains('document-page-spacer') &&
          Math.abs(event.clientY - row.getBoundingClientRect().bottom) <= 6
      ) ?? null
    );
  }

  private dragRow(event: PointerEvent) {
    if (event.button !== 0 || this.rowResizeCleanup) return;
    const row = this.getRowResizeTarget(event);
    const window = this.dom.ownerDocument.defaultView;
    if (!row || !window) return;

    event.preventDefault();
    event.stopPropagation();
    const bounds = row.getBoundingClientRect();
    const layoutWidth = parseFloat(getComputedStyle(this.table).width);
    const scale = layoutWidth ? this.table.getBoundingClientRect().width / layoutWidth : 1;
    const paper = getComputedStyle(this.view.dom);
    const paperTop = this.view.dom.getBoundingClientRect().top;
    const pageHeight = readEditorPageRects(paper)
      .findLast(({ top }) => top <= (bounds.top - paperTop) / scale)?.height;
    const maxHeight = pageHeight
      ? Math.min(
          MAX_DOCUMENT_TABLE_ROW_HEIGHT,
          Math.floor(pageHeight - parseFloat(paper.paddingTop) - parseFloat(paper.paddingBottom))
        )
      : MAX_DOCUMENT_TABLE_ROW_HEIGHT;
    const rows = Array.from(this.contentDOM.rows).filter(
      (item) => !item.classList.contains('document-page-spacer')
    );
    const rowIndex = rows.indexOf(row) + 1;
    const id = String(++nextRowResizeId);
    const preview = this.dom.ownerDocument.createElement('style');
    preview.textContent = `[data-row-resize-id="${id}"] > .document-table-viewport > table > tbody > tr:nth-child(${rowIndex} of :not(.document-page-spacer)) { height: var(--document-drag-row-height) !important; }`;
    this.dom.dataset.rowResizeId = id;
    this.dom.classList.add('document-table-row-resize');
    this.dom.append(preview);
    let height: number | undefined;

    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== event.pointerId) return;
      height = Math.max(
        MIN_DOCUMENT_TABLE_ROW_HEIGHT,
        Math.min(maxHeight, Math.round((bounds.height + pointer.clientY - event.clientY) / scale))
      );
      this.dom.style.setProperty('--document-drag-row-height', `${height}px`);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', finish, true);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('blur', cleanup);
      preview.remove();
      this.dom.style.removeProperty('--document-drag-row-height');
      this.dom.classList.remove('document-table-row-resize');
      delete this.dom.dataset.rowResizeId;
      this.rowResizeCleanup = undefined;
    };
    const cancel = (pointer: PointerEvent) => {
      if (pointer.pointerId === event.pointerId) cleanup();
    };
    const finish = (pointer: PointerEvent) => {
      if (pointer.pointerId !== event.pointerId) return;
      try {
        if (height === undefined || !row.isConnected || this.view.isDestroyed) return;
        const position = this.view.posAtDOM(row, 0) - 1;
        const node = this.view.state.doc.nodeAt(position);
        if (node?.type.name === 'tableRow' && node.attrs.rowHeight !== height) {
          this.view.dispatch(
            this.view.state.tr.setNodeMarkup(position, undefined, {
              ...node.attrs,
              rowHeight: height,
            })
          );
        }
      } finally {
        cleanup();
      }
    };

    this.rowResizeCleanup = cleanup;
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', finish, true);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('blur', cleanup);
  }

  private applyEdges(
    left = Number(this.node.attrs.leftEdge),
    right = Number(this.node.attrs.rightEdge),
    previewWidths?: number[]
  ) {
    this.dom.style.marginLeft = `calc(var(--document-section-inset, 0px) + max(${left}px, calc(-1 * var(--document-paper-padding-left, 800px))))`;
    this.dom.style.marginRight = `calc(var(--document-section-inset, 0px) + max(${right}px, calc(-1 * var(--document-paper-padding-right, 800px))))`;

    const cols = Array.from(this.colgroup.children) as HTMLElement[];
    const widths =
      previewWidths ??
      cols.map((_, index) => {
        const row = this.node.firstChild;
        if (!row) return 0;
        let column = index;
        for (let cellIndex = 0; cellIndex < row.childCount; cellIndex += 1) {
          const cell = row.child(cellIndex);
          if (column < cell.attrs.colspan) return Number(cell.attrs.colwidth?.[column] ?? 0);
          column -= cell.attrs.colspan;
        }
        return 0;
      });

    const total = widths.reduce((sum, width) => sum + width, 0);
    const width = this.dom.clientWidth;
    const flexible = widths.filter((value) => !value).length;
    if (total && width && (!flexible || total + flexible * this.cellMinWidth >= width)) {
      const weightedTotal = total + flexible * this.cellMinWidth;
      cols.forEach((column, index) => {
        column.style.minWidth = '';
        column.style.width = `${((widths[index] || this.cellMinWidth) / weightedTotal) * 100}%`;
      });
    }
  }

  private measureColumnWidths() {
    const scale = this.table.clientWidth
      ? this.table.getBoundingClientRect().width / this.table.clientWidth
      : 1;
    return Array.from(this.colgroup.children, (column) =>
      Math.max(1, column.getBoundingClientRect().width / (scale || 1))
    );
  }

  private resizeEdgeColumn(side: DocumentTableEdge, value: number, widths: number[]) {
    const edge = side === 'left' ? 'leftEdge' : 'rightEdge';
    const index = side === 'left' ? 0 : widths.length - 1;
    const delta = Number(this.node.attrs[edge]) - value;
    return widths.map((width, column) => (column === index ? Math.max(1, width + delta) : width));
  }

  private limitEdge(side: DocumentTableEdge, value: number, widths: number[]) {
    const parent = this.dom.parentElement;
    if (!parent) return 0;
    const style = getComputedStyle(parent);
    const paddingLeft = parseFloat(style.paddingLeft) || 0;
    const paddingRight = parseFloat(style.paddingRight) || 0;
    const contentWidth =
      this.dom.clientWidth +
      Math.max(Number(this.node.attrs.leftEdge), -paddingLeft) +
      Math.max(Number(this.node.attrs.rightEdge), -paddingRight);
    const minWidth = Math.max(72, this.colgroup.childElementCount * this.cellMinWidth);
    const other = Number(this.node.attrs[side === 'left' ? 'rightEdge' : 'leftEdge']);
    const min = Math.ceil(-(side === 'left' ? paddingLeft : paddingRight));
    const edge = side === 'left' ? 'leftEdge' : 'rightEdge';
    const edgeWidth = widths[side === 'left' ? 0 : widths.length - 1];
    const columnLimit =
      edgeWidth === undefined
        ? Infinity
        : Number(this.node.attrs[edge]) + Math.max(0, edgeWidth - this.cellMinWidth);
    const max = Math.max(min, Math.floor(Math.min(contentWidth - minWidth - other, columnLimit)));
    return readTableEdge(String(Math.round(Math.min(max, Math.max(min, value)))));
  }

  private commitEdge(side: DocumentTableEdge, value: number, widths: number[]) {
    const position = this.view.state.doc.resolve(this.view.posAtDOM(this.contentDOM, 0));
    for (let depth = position.depth; depth > 0; depth -= 1) {
      const node = position.node(depth);
      if (node.type.name !== this.node.type.name) continue;
      const edge = side === 'left' ? 'leftEdge' : 'rightEdge';
      if (node.attrs[edge] !== value) {
        const tableStart = position.start(depth);
        const tableMap = TableMap.get(node);
        const resized = this.resizeEdgeColumn(side, value, widths);
        const tr = this.view.state.tr.setNodeMarkup(tableStart - 1, undefined, {
          ...node.attrs,
          [edge]: value,
        });
        if (resized.length === tableMap.width) {
          for (const offset of new Set(tableMap.map)) {
            const cell = node.nodeAt(offset);
            if (!cell) continue;
            const { left, right } = tableMap.findCell(offset);
            const colwidth = resized.slice(left, right).map(Math.round);
            tr.setNodeMarkup(tableStart + offset, undefined, { ...cell.attrs, colwidth });
          }
        }
        this.view.dispatch(tr);
      }
      return;
    }
  }

  private dragEdge(event: PointerEvent, handle: HTMLButtonElement, side: DocumentTableEdge) {
    if (event.button !== 0 || !this.view.editable) return;
    event.preventDefault();
    event.stopPropagation();
    const base = Number(this.node.attrs[side === 'left' ? 'leftEdge' : 'rightEdge']);
    const widths = this.measureColumnWidths();
    const scale = this.dom.clientWidth
      ? this.dom.getBoundingClientRect().width / this.dom.clientWidth
      : 1;
    let value = base;
    this.draggingEdge = true;
    handle.setPointerCapture(event.pointerId);

    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== event.pointerId) return;
      value = this.limitEdge(
        side,
        base + ((pointer.clientX - event.clientX) / scale) * (side === 'left' ? 1 : -1),
        widths
      );
      const resized = this.resizeEdgeColumn(side, value, widths);
      if (side === 'left') this.applyEdges(value, undefined, resized);
      else this.applyEdges(undefined, value, resized);
    };
    const end = (pointer: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', end);
      this.draggingEdge = false;
      if (pointer.type === 'lostpointercapture') this.commitEdge(side, value, widths);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', end);
  }
}
