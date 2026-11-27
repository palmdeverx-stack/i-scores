'use client';

import type { Dayjs } from 'dayjs';
import type {
  DocumentField,
  CustomDocumentFieldKind,
  DocumentFieldOptionSource,
} from 'src/lib/document-fields';

import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';

import { ThaiDateAdapter } from 'src/locales/thai-date-adapter';
import { getDocumentFieldDateParts } from 'src/lib/document-fields';

import { Field } from 'src/components/hook-form';

import { DocumentMasterFieldInput } from './document-master-field-input';
import { DocumentAdditionalFieldInput } from './document-additional-field-input';

export function DocumentCustomFieldInput({
  name,
  label,
  kind,
  source,
  dateDisplay,
  schoolId,
  disabled,
  autoFocus,
  onDateChange,
  onDateError,
}: {
  name: string;
  label: string;
  kind: CustomDocumentFieldKind;
  source?: DocumentFieldOptionSource;
  dateDisplay?: DocumentField['dateDisplay'];
  schoolId: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onDateChange: (value: string) => void;
  onDateError?: (invalid: boolean) => void;
}) {
  if (kind === 'text' || kind === 'textarea' || kind === 'autocomplete') {
    return (
      <DocumentMasterFieldInput
        name={name}
        label={label}
        source={source}
        schoolId={schoolId}
        disabled={disabled}
        autoFocus={autoFocus}
      >
        <Field.Text
          name={name}
          label={label}
          disabled={disabled}
          autoFocus={autoFocus}
          multiline={kind === 'textarea'}
          rows={kind === 'textarea' ? 4 : undefined}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
      </DocumentMasterFieldInput>
    );
  }

  if (kind !== 'date' && kind !== 'datetime' && kind !== 'time') {
    return (
      <DocumentAdditionalFieldInput
        name={name}
        label={label}
        kind={kind}
        source={source}
        schoolId={schoolId}
        disabled={disabled}
        autoFocus={autoFocus}
      />
    );
  }

  const dateParts = getDocumentFieldDateParts(dateDisplay);
  const dateTokens = { day: 'D', month: 'MMMM', year: 'YYYY' };
  const dateFormat = dateParts.map((part) => dateTokens[part]).join(' ');
  const dateViews = [...dateParts].reverse();
  const withTime = kind === 'datetime';
  const pickerProps = {
    name,
    label,
    disabled,
    autoFocus,
    format: kind === 'time' ? 'HH:mm' : withTime ? 'D MMMM YYYY HH:mm' : dateFormat,
    onError: (reason: unknown) => onDateError?.(Boolean(reason)),
    onChange: (date: Dayjs | null) => {
      if (!date || date.isValid()) {
        const value = !date
          ? ''
          : kind === 'time'
            ? `2000-01-01T${date.format('HH:mm')}`
            : date.format(withTime ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD');
        onDateChange(value);
      }
    },
    slotProps: { field: { clearable: !disabled }, textField: { fullWidth: true } },
  };

  return (
    <LocalizationProvider dateAdapter={ThaiDateAdapter} adapterLocale="th">
      {kind === 'time' ? (
        <Field.TimePicker {...pickerProps} ampm={false} />
      ) : withTime ? (
        <Field.DateTimePicker {...pickerProps} ampm={false} />
      ) : (
        <Field.DatePicker {...pickerProps} views={dateViews} />
      )}
    </LocalizationProvider>
  );
}
