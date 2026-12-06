import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiLogOut, FiShield } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_PHONE_COUNTRY, getCountryForPhoneNumber, normalizePhoneNumber } from '../utils/phoneNumber';
import { requestPhoneOTP, verifyPhoneOTP } from '../services/authService';
import { PhoneNumberInput } from '../components/PhoneNumberInput';
import type { CountryCode } from 'libphonenumber-js';

const getErrorMessage = (error: unknown) => {
  const responseMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return responseMessage || 'Something went wrong. Please try again.';
};

const PhoneVerificationPage: React.FC = () => {
  const { user, updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState(user?.phone_number || '');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>(
    getCountryForPhoneNumber(user?.phone_number || '') || DEFAULT_PHONE_COUNTRY
  );
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [deliveryChannel, setDeliveryChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [sentVia, setSentVia] = useState<'whatsapp' | 'email' | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [isChangingPhone, setIsChangingPhone] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const isVerified = user?.phone_verified === true && Boolean(user.phone_number);

  useEffect(() => {
    if (user?.email_verified === false && user.email) {
      navigate('/verify', { replace: true, state: { email: user.email } });
    }
  }, [navigate, user?.email, user?.email_verified]);

  const sendCode = async (channel: 'whatsapp' | 'email') => {
    const normalizedPhone = normalizePhoneNumber(phone, phoneCountry);
    if (!normalizedPhone) {
      toast.error('Enter a valid phone number for the selected country.');
      return;
    }

    setIsSending(true);
    try {
      const response = await requestPhoneOTP(normalizedPhone, channel);
      const actualChannel = response.data?.delivery_channel || channel;
      setPhone(response.data?.phone_number || normalizedPhone);
      setPhoneCountry(getCountryForPhoneNumber(response.data?.phone_number || normalizedPhone) || phoneCountry);
      setSentVia(actualChannel);
      setFallbackUsed(Boolean(response.data?.fallback_used));
      setCodeSent(true);
      toast.success(response.message);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  const handleSendCode = async (event: React.FormEvent) => {
    event.preventDefault();
    await sendCode(deliveryChannel);
  };

  const handleVerifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      toast.error('Enter the 6-digit code sent to your WhatsApp or email.');
      return;
    }

    setIsVerifying(true);
    try {
      const response = await verifyPhoneOTP(otp);
      updateUser({
        phone_number: response.data?.phone_number || phone,
        phone_verified: response.data?.phone_verified === true,
      });
      setCodeSent(false);
      setIsChangingPhone(false);
      setOtp('');
      toast.success(response.message);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleContinue = () => {
    const userType = user?.user_type?.toLowerCase();
    const isProvider = userType === 'diagnosticprovider' || userType === 'clinician' || userType === 'provider';
    const target = isProvider
      ? user?.is_onboarding_complete || user?.provider?.profile_complete || user?.profile_complete
        ? '/provider/dashboard'
        : '/welcome-provider'
      : user?.is_onboarding_complete
        ? '/booking-history'
        : '/patient/my-account';
    navigate(target, { replace: true });
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <main className="min-h-[calc(100vh-theme(spacing.16))] flex items-center justify-center bg-[#F6F8FA] px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-7 shadow-sm">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-[#06202E]">
          {isVerified && !isChangingPhone ? <FiCheckCircle size={24} /> : <FiShield size={24} />}
        </div>
        <h1 className="text-2xl font-bold text-[#06202E]">
          {isVerified && !isChangingPhone ? 'Phone number verified' : 'Verify your phone number'}
        </h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">
          {isVerified && !isChangingPhone
            ? `Your account phone number ${user?.phone_number || ''} is verified.`
            : 'We can send your one-time verification code via WhatsApp or email. Check either your WhatsApp or email inbox to verify your account.'}
        </p>

        {isVerified && !isChangingPhone ? (
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={handleContinue}
              className="w-full rounded-lg bg-[#06202E] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b3448]"
            >
              Continue to your account
            </button>
            <button
              type="button"
              onClick={() => setIsChangingPhone(true)}
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Change phone number
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleSendCode} className="mt-6 space-y-4">
              <PhoneNumberInput
                id="phone-number"
                label="Phone number"
                value={phone}
                country={phoneCountry}
                onChange={(value) => {
                  setPhone(value);
                  setCodeSent(false);
                  setSentVia(null);
                  setFallbackUsed(false);
                }}
                onCountryChange={setPhoneCountry}
              />

              <div>
                <span className="mb-1.5 block text-sm font-medium text-gray-700">
                  Receive code via
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryChannel('whatsapp')}
                    className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                      deliveryChannel === 'whatsapp'
                        ? 'border-[#06202E] bg-[#06202E] text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryChannel('email')}
                    className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
                      deliveryChannel === 'email'
                        ? 'border-[#06202E] bg-[#06202E] text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    Email
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSending}
                className="w-full rounded-lg bg-[#06202E] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0b3448] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSending
                  ? 'Sending code...'
                  : codeSent
                    ? `Resend code via ${deliveryChannel === 'email' ? 'Email' : 'WhatsApp'}`
                    : `Send code via ${deliveryChannel === 'email' ? 'Email' : 'WhatsApp'}`}
              </button>
            </form>

            {codeSent && (
              <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
                <div className="rounded-lg border border-blue-100 bg-blue-50 px-3.5 py-2.5 text-xs leading-5 text-[#06202E]">
                  {sentVia === 'email' ? (
                    <>
                      {fallbackUsed ? 'WhatsApp was unavailable, so we sent your code to ' : 'Code sent to '}
                      <strong>{user?.email || 'your email'}</strong>. Check your email inbox (or spam folder).
                    </>
                  ) : (
                    <>
                      Code sent to your <strong>WhatsApp</strong>. Didn&apos;t get it?{' '}
                      <button
                        type="button"
                        disabled={isSending}
                        onClick={() => {
                          setDeliveryChannel('email');
                          void sendCode('email');
                        }}
                        className="font-semibold underline hover:opacity-80 disabled:opacity-50"
                      >
                        Send to email instead
                      </button>
                      .
                    </>
                  )}
                </div>
                <div>
                  <label htmlFor="phone-otp" className="mb-1.5 block text-sm font-medium text-gray-700">
                    6-digit verification code (WhatsApp or email)
                  </label>
                  <input
                    id="phone-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-lg border border-gray-300 px-3.5 py-3 text-center text-lg tracking-[0.3em] text-gray-900 outline-none focus:border-[#06202E] focus:ring-2 focus:ring-[#06202E]/20"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={isVerifying}
                  className="w-full rounded-lg border border-[#06202E] px-4 py-3 text-sm font-semibold text-[#06202E] hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isVerifying ? 'Verifying...' : 'Verify phone number'}
                </button>
              </form>
            )}
          </>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className="mt-6 flex w-full items-center justify-center gap-2 py-2 text-sm text-gray-500 hover:text-[#06202E]"
        >
          <FiLogOut size={15} />
          Sign out
        </button>
      </section>
    </main>
  );
};

export default PhoneVerificationPage;
