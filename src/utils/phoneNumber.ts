import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export const DEFAULT_PHONE_COUNTRY: CountryCode = 'NG';

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });

export const PHONE_COUNTRIES = getCountries()
  .map((country) => ({
    code: country,
    name: countryNames.of(country) || country,
    callingCode: getCountryCallingCode(country),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const getCountryForPhoneNumber = (value: string): CountryCode | undefined =>
  parsePhoneNumberFromString(value.trim())?.country;

export const normalizePhoneNumber = (
  value: string,
  country: CountryCode = DEFAULT_PHONE_COUNTRY
): string | null => {
  const parsed = parsePhoneNumberFromString(value.trim(), country);
  return parsed?.isValid() ? parsed.number : null;
};
