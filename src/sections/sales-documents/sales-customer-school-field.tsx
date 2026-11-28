import type { SalesSellerInput } from './sales-seller-schema';
import type { SalesSeller, SalesCustomerSchool } from './sales-seller-actions';

import { useWatch, useFormContext } from 'react-hook-form';

import { Field } from 'src/components/hook-form';

export function SalesCustomerSchoolField({
  schools,
  customers,
  currentCustomerId,
  disabled,
  loading,
  error,
}: {
  schools: SalesCustomerSchool[];
  customers: SalesSeller[];
  currentCustomerId?: string;
  disabled: boolean;
  loading: boolean;
  error: boolean;
}) {
  const { control, getValues, setValue } = useFormContext<SalesSellerInput>();
  const linkedSchoolIds = new Set(
    customers
      .filter((customer) => customer.id !== currentCustomerId)
      .map((customer) => customer.schoolId)
  );

  const schoolId = useWatch({ control, name: 'schoolId' });

  return (
    <Field.Autocomplete
      name="schoolId"
      label="เลือกจากโรงเรียน"
      options={schools}
      value={schools.find((school) => school.id === schoolId) ?? null}
      loading={loading}
      disabled={disabled || loading || error}
      getOptionKey={(school) => school.id}
      getOptionLabel={(school) => `${school.name} · ${school.code}`}
      getOptionDisabled={(school) => linkedSchoolIds.has(school.id)}
      onChange={(_, school) => {
        setValue('schoolId', school?.id ?? null, { shouldDirty: true, shouldValidate: true });
        if (school && !getValues('name').trim()) {
          setValue('name', school.name, { shouldDirty: true, shouldValidate: true });
        }
      }}
      slotProps={{ textfield: error ? { error: true } : undefined }}
      helperText={
        error
          ? 'โหลดรายชื่อโรงเรียนไม่สำเร็จ'
          : 'เลือกได้ภายหลัง โรงเรียนที่ผูกแล้วจะแสดงเป็นตัวเลือกที่ปิดไว้'
      }
    />
  );
}
