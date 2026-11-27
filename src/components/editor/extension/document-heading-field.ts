import { Mark } from '@tiptap/react';

import {
  readDocumentField,
  isMultiDocumentField,
  DOCUMENT_FIELD_ATTRIBUTE,
  readDocumentFieldDateValue,
  readDocumentFieldSelections,
  DOCUMENT_FIELD_KIND_ATTRIBUTE,
  DOCUMENT_FIELD_LABEL_ATTRIBUTE,
  DOCUMENT_FIELD_PROMPT_ATTRIBUTE,
  DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE,
  DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE,
  DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE,
  DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE,
  DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE,
} from 'src/lib/document-fields';

export const DocumentHeadingField = Mark.create({
  name: 'documentHeadingField',
  inclusive: false,
  addAttributes() {
    return {
      key: { default: null, rendered: false },
      label: { default: null, rendered: false },
      kind: { default: null, rendered: false },
      presentation: { default: null, rendered: false },
      prompt: { default: null, rendered: false },
      dateDisplay: { default: null, rendered: false },
      dateValue: { default: null, rendered: false },
      optionSource: { default: null, rendered: false },
      selections: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [
      {
        tag: `span[${DOCUMENT_FIELD_ATTRIBUTE}]`,
        getAttrs: (element) => {
          const field = readDocumentField(
            element.getAttribute(DOCUMENT_FIELD_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_LABEL_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_KIND_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_PROMPT_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE),
            element.getAttribute(DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE)
          );
          if (!field) return false;
          const dateValue =
            field.kind === 'date'
              ? readDocumentFieldDateValue(
                  element.getAttribute(DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE)
                )
              : undefined;
          const selections = isMultiDocumentField(field.kind)
            ? readDocumentFieldSelections(element.getAttribute(DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE))
            : [];
          return {
            ...field,
            dateValue,
            selections: selections.length ? JSON.stringify(selections) : null,
          };
        },
      },
    ];
  },
  renderHTML({ mark }) {
    return [
      'span',
      {
        [DOCUMENT_FIELD_ATTRIBUTE]: mark.attrs.key,
        [DOCUMENT_FIELD_LABEL_ATTRIBUTE]: mark.attrs.label,
        [DOCUMENT_FIELD_KIND_ATTRIBUTE]: mark.attrs.kind,
        [DOCUMENT_FIELD_PRESENTATION_ATTRIBUTE]: mark.attrs.presentation,
        [DOCUMENT_FIELD_PROMPT_ATTRIBUTE]: mark.attrs.prompt,
        [DOCUMENT_FIELD_DATE_DISPLAY_ATTRIBUTE]: mark.attrs.dateDisplay,
        [DOCUMENT_FIELD_DATE_VALUE_ATTRIBUTE]: mark.attrs.dateValue,
        [DOCUMENT_FIELD_OPTION_SOURCE_ATTRIBUTE]: mark.attrs.optionSource,
        [DOCUMENT_FIELD_SELECTIONS_ATTRIBUTE]: mark.attrs.selections,
      },
      0,
    ];
  },
});
