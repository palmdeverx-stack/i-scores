import type { Node } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import type { DocumentTableEdge, DocumentTableCellFormat } from 'src/lib/document-table';

import { Extension } from '@tiptap/react';
import { TableView } from '@tiptap/extension-table';

import {
  readTableEdge,
  readTableRowHeight,
  readTableCellFormat,
  MIN_DOCUMENT_TABLE_ROW_HEIGHT,
  MAX_DOCUMENT_TABLE_ROW_HEIGHT,
  DOCUMENT_TABLE_EDGE_ATTRIBUTES,
  DOCUMENT_TABLE_CELL_ATTRIBUTES,
  DOCUMENT_TABLE_ROW_HEIGHT_ATTRIBUTE,
} from 'src/lib/document-table';

let nextRowResizeId = 0;

export const DocumentTableEdges = Extension.create({
  name: 'documentTableEdges',
  addGlobalAttributes() {
    return [
      {
        types: ['table'],
        attributes: Object.fromEntries(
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
        this.commitEdge(
          side,
          this.limitEdge(
            side,
            this.node.attrs[edge] +
              direction * (side === 'left' ? 1 : -1) * (event.shiftKey ? 10 : 2)
          )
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
    const pageHeight = parseFloat(paper.getPropertyValue('--document-page-height'));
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
    right = Number(this.node.attrs.rightEdge)
  ) {
    this.dom.style.marginLeft = `max(${left}px, calc(-1 * var(--document-paper-padding-left, 800px)))`;
    this.dom.style.marginRight = `max(${right}px, calc(-1 * var(--document-paper-padding-right, 800px)))`;

    const cols = Array.from(this.colgroup.children) as HTMLElement[];
    const widths = cols.map((_, index) => {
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

    // Preserve resized column proportions when the table edges move.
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

  private limitEdge(side: DocumentTableEdge, value: number) {
    const parent = this.dom.parentElement;
    if (!parent) return 0;
    const style = getComputedStyle(parent);
    const paddingLeft = parseFloat(style.paddingLeft) || 0;
    const paddingRight = parseFloat(style.paddingRight) || 0;
    const contentWidth = parent.clientWidth - paddingLeft - paddingRight;
    const minWidth = Math.max(72, this.colgroup.childElementCount * this.cellMinWidth);
    const other = Number(this.node.attrs[side === 'left' ? 'rightEdge' : 'leftEdge']);
    const min = Math.ceil(-(side === 'left' ? paddingLeft : paddingRight));
    const max = Math.max(min, Math.floor(contentWidth - minWidth - other));
    return readTableEdge(String(Math.round(Math.min(max, Math.max(min, value)))));
  }

  private commitEdge(side: DocumentTableEdge, value: number) {
    const position = this.view.state.doc.resolve(this.view.posAtDOM(this.contentDOM, 0));
    for (let depth = position.depth; depth > 0; depth -= 1) {
      const node = position.node(depth);
      if (node.type.name !== this.node.type.name) continue;
      const edge = side === 'left' ? 'leftEdge' : 'rightEdge';
      if (node.attrs[edge] !== value) {
        this.view.dispatch(
          this.view.state.tr.setNodeMarkup(position.before(depth), undefined, {
            ...node.attrs,
            [edge]: value,
          })
        );
      }
      return;
    }
  }

  private dragEdge(event: PointerEvent, handle: HTMLButtonElement, side: DocumentTableEdge) {
    if (event.button !== 0 || !this.view.editable) return;
    event.preventDefault();
    event.stopPropagation();
    const base = Number(this.node.attrs[side === 'left' ? 'leftEdge' : 'rightEdge']);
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
        base + ((pointer.clientX - event.clientX) / scale) * (side === 'left' ? 1 : -1)
      );
      if (side === 'left') this.applyEdges(value);
      else this.applyEdges(undefined, value);
    };
    const end = (pointer: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', end);
      this.draggingEdge = false;
      if (pointer.type === 'lostpointercapture') this.commitEdge(side, value);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', end);
  }
}
