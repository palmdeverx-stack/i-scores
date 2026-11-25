import type { ThaiProvince } from 'src/lib/thai-address';
import type { ExternalOrganizationDetails } from 'src/lib/external-organizations';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWatch, useFormContext } from 'react-hook-form';

import TextField from '@mui/material/TextField';
import Autocomplete from '@mui/material/Autocomplete';

import { filterThaiAddressByPostalCode } from 'src/lib/thai-address';

import { Field } from 'src/components/hook-form';

async function loadThaiAddress(): Promise<ThaiProvince[]> {
  const response = await fetch('/data/thai-address.json');
  if (!response.ok) throw new Error('โหลดข้อมูลพื้นที่ไม่สำเร็จ');
  return response.json();
}

const EMPTY_PROVINCES: ThaiProvince[] = [];

export function ExternalOrganizationAddressFields() {
  const { control, setValue, getValues } = useFormContext<{
    details: ExternalOrganizationDetails;
  }>();
  const details = useWatch({ control, name: 'details' });
  const [lookupCode, setLookupCode] = useState('');
  const dataset = useQuery({
    queryKey: ['thai-address'],
    queryFn: loadThaiAddress,
    staleTime: Infinity,
  });
  const provinces = dataset.data ?? EMPTY_PROVINCES;
  const postalMatches = useMemo(
    () => (lookupCode ? filterThaiAddressByPostalCode(provinces, lookupCode) : []),
    [lookupCode, provinces]
  );
  const provinceOptions = postalMatches.length ? postalMatches : provinces;
  const province = provinceOptions.find((area) => area.name === details?.province);
  const district = province?.districts.find((area) => area.name === details?.district);

  function changePostalCode(raw: string) {
    const code = raw.replace(/[^0-9]/g, '').slice(0, 5);
    setValue('details.postalCode', code, { shouldDirty: true, shouldValidate: true });
    setLookupCode(code.length === 5 ? code : '');
    if (code.length !== 5) return;

    const matchingProvinces = filterThaiAddressByPostalCode(provinces, code);
    if (!matchingProvinces.length) return;

    const current = getValues('details');
    const matchingProvince =
      matchingProvinces.find((area) => area.name === current.province) ??
      (matchingProvinces.length === 1 ? matchingProvinces[0] : undefined);
    const matchingDistrict =
      matchingProvince?.districts.find((area) => area.name === current.district) ??
      (matchingProvince?.districts.length === 1 ? matchingProvince.districts[0] : undefined);
    const matchingSubdistrict =
      matchingDistrict?.subdistricts.find((area) => area.name === current.subdistrict) ??
      (matchingDistrict?.subdistricts.length === 1 ? matchingDistrict.subdistricts[0] : undefined);

    setValue('details.province', matchingProvince?.name ?? '', { shouldDirty: true });
    setValue('details.district', matchingDistrict?.name ?? '', { shouldDirty: true });
    setValue('details.subdistrict', matchingSubdistrict?.name ?? '', { shouldDirty: true });
  }

  function clearPostalLookup() {
    setLookupCode('');
    setValue('details.postalCode', '', { shouldDirty: true, shouldValidate: true });
  }

  return (
    <>
      <Autocomplete
        options={provinceOptions.map((area) => area.name)}
        value={details?.province || null}
        loading={dataset.isPending}
        disabled={dataset.isPending || dataset.isError}
        onChange={(_, name) => {
          setValue('details.province', name ?? '', { shouldDirty: true });
          setValue('details.district', '', { shouldDirty: true });
          setValue('details.subdistrict', '', { shouldDirty: true });
          if (!name || !postalMatches.length) clearPostalLookup();
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="จังหวัด"
            helperText={dataset.isError ? 'โหลดข้อมูลพื้นที่ไม่สำเร็จ' : undefined}
          />
        )}
      />
      <Autocomplete
        options={province?.districts.map((area) => area.name) ?? []}
        value={details?.district || null}
        disabled={!province}
        onChange={(_, name) => {
          setValue('details.district', name ?? '', { shouldDirty: true });
          setValue('details.subdistrict', '', { shouldDirty: true });
          if (!name || !postalMatches.length) clearPostalLookup();
        }}
        renderInput={(params) => <TextField {...params} label="อำเภอ / เขต" />}
      />
      <Autocomplete
        options={district?.subdistricts.map((area) => area.name) ?? []}
        value={details?.subdistrict || null}
        disabled={!district}
        onChange={(_, name) => {
          setValue('details.subdistrict', name ?? '', { shouldDirty: true });
          setLookupCode('');
          setValue(
            'details.postalCode',
            district?.subdistricts.find((area) => area.name === name)?.postalCode ?? '',
            { shouldDirty: true, shouldValidate: true }
          );
        }}
        renderInput={(params) => <TextField {...params} label="ตำบล / แขวง" />}
      />
      <Field.Text
        name="details.postalCode"
        label="รหัสไปรษณีย์"
        disabled={dataset.isPending}
        onChange={(event) => changePostalCode(event.target.value)}
        helperText={
          lookupCode && dataset.data && !postalMatches.length
            ? 'ไม่พบพื้นที่ในชุดข้อมูลสำหรับรหัสนี้'
            : 'กรอกรหัส 5 หลักเพื่อค้นหาพื้นที่'
        }
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5 } }}
      />
    </>
  );
}
