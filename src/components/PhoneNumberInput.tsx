import { isSupportedCountry, type CountryCode } from 'libphonenumber-js';
import { PHONE_COUNTRIES } from '../utils/phoneNumber';

interface PhoneNumberInputProps {
  id: string;
  label: string;
  value: string;
  country: CountryCode;
  onChange: (value: string) => void;
  onCountryChange: (country: CountryCode) => void;
  error?: string;
  hint?: string;
}

export const PhoneNumberInput = ({
  id,
  label,
  value,
  country,
  onChange,
  onCountryChange,
  error,
  hint,
}: PhoneNumberInputProps) => {
  const countryId = `${id}-country`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col">
      <label htmlFor={countryId} className="mb-2 font-medium text-gray-700">
        Country
      </label>
      <select
        id={countryId}
        aria-label={`${label} country`}
        value={country}
        onChange={(event) => {
          if (isSupportedCountry(event.target.value)) {
            onCountryChange(event.target.value);
          }
        }}
        className="mb-3 h-12 w-full rounded-lg border border-gray-300 bg-white px-3 focus:border-[#06202E] focus:outline-none focus:ring-2 focus:ring-[#06202E]/20"
      >
        {PHONE_COUNTRIES.map(({ code, name, callingCode }) => (
          <option key={code} value={code}>
            {name} (+{callingCode})
          </option>
        ))}
      </select>
      <label htmlFor={id} className="mb-2 font-medium text-gray-700">
        {label}
      </label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Enter phone number"
        aria-describedby={[hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined}
        aria-invalid={Boolean(error)}
        className={`h-12 w-full rounded-lg border px-4 focus:border-[#06202E] focus:outline-none focus:ring-2 focus:ring-[#06202E]/20 ${
          error ? 'border-red-500' : 'border-gray-300'
        }`}
      />
      {hint && <p id={hintId} className="mt-1 text-xs text-gray-500">{hint}</p>}
      <div id={errorId} className="mt-1 min-h-5 text-xs text-red-500" aria-live="polite">
        {error}
      </div>
    </div>
  );
};
