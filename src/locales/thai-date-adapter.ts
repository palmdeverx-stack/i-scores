import 'dayjs/locale/th';

import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';

export class ThaiDateAdapter extends AdapterDayjs {
  constructor(...args: ConstructorParameters<typeof AdapterDayjs>) {
    super(...args);

    const formatDate = this.formatByString;
    const parseDate = this.parse;
    this.formatByString = (value, format) =>
      formatDate(
        value,
        format.replace(/\[[^\]]*\]|YYYY/g, (token) =>
          token === 'YYYY' ? `[${value.year() + 543}]` : token
        )
      );
    this.parse = (value, format) => {
      const gregorianValue = format.includes('YYYY')
        ? value.replace(/\b\d{4}\b/, (year) =>
            Number(year) >= 2400 ? String(Number(year) - 543) : year
          )
        : value;
      return parseDate(gregorianValue, format);
    };
  }
}
