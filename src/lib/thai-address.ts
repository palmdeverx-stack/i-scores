// Data from kongvut/thai-province-data (MIT). See public/data/thai-address.LICENSE.txt.
export type ThaiSubdistrict = { name: string; postalCode: string };
export type ThaiDistrict = { name: string; subdistricts: ThaiSubdistrict[] };
export type ThaiProvince = { name: string; districts: ThaiDistrict[] };

export function filterThaiAddressByPostalCode(provinces: ThaiProvince[], postalCode: string) {
  return provinces.flatMap((province) => {
    const districts = province.districts.flatMap((district) => {
      const subdistricts = district.subdistricts.filter((area) => area.postalCode === postalCode);
      return subdistricts.length ? [{ ...district, subdistricts }] : [];
    });
    return districts.length ? [{ ...province, districts }] : [];
  });
}
