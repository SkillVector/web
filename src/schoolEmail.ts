export const schoolSuffix = '@cjlu.edu.cn'

export function isSchoolEmail(address: string) {
  const prefix = address.slice(0, -schoolSuffix.length)
  return address.toLowerCase().endsWith(schoolSuffix) && prefix.length <= 64 &&
    /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(prefix)
}
