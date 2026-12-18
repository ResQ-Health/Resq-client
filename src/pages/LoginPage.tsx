import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import SignupChooser from '../components/SignupChooser';
import googleLogo from '/icons/googleicon.png';
import { AiOutlineEye, AiOutlineEyeInvisible } from 'react-icons/ai';
import { useLogin, useOAuthLogin, useExchangeHandoffToken } from '../services/authService';
import { useAuth } from '../contexts/AuthContext';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../config/firebase';
import toast from 'react-hot-toast';
import { SEO } from '../components/SEO';
import { getWebsiteSignInUrl } from '../config/logoutRedirect';

interface LoginPageProps {
  expectedRole?: 'patient' | 'provider';
}

export const LoginPage: React.FC<LoginPageProps> = ({ expectedRole }) => {
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const navigate = useNavigate();
  const location = useLocation();
  const { login, logout } = useAuth();
  const loginMutation = useLogin();
  const oauthLoginMutation = useOAuthLogin();
  const handoffExchangeMutation = useExchangeHandoffToken();
  const exchangedCodeRef = useRef<string | null>(null);
  const handledHandoffSuccessRef = useRef(false);

  const isProviderPortal = expectedRole === 'provider';
  const canonicalPath = isProviderPortal
    ? '/sign-in/provider'
    : expectedRole === 'patient'
      ? '/sign-in'
      : '/login';

  const handleSuccessfulAuth = (authData: any) => {
    const token = authData?.data?.token;
    const userData = authData?.data;

    if (!token || !userData) {
      toast.error('Authentication succeeded, but user data is missing.');
      return;
    }

    const isOnboardingComplete =
      userData.is_onboarding_complete ??
      userData.provider?.profile_complete ??
      userData.profile_complete ??
      false;

    // Save token and normalized user into AuthContext
    login(token, {
      ...userData,
      is_onboarding_complete: !!isOnboardingComplete,
    });

    const userType = userData.user_type?.toLowerCase();
    const isProvider =
      userType === 'diagnosticprovider' ||
      userType === 'provider' ||
      userType === 'clinician';

    if (expectedRole === 'provider' && !isProvider) {
      logout();
      toast.error('Please use the Patient sign-in flow for patient accounts.');
      navigate('/sign-in', { replace: true });
      return;
    }

    if (expectedRole === 'patient' && isProvider) {
      logout();
      toast.error('Please use the Provider sign-in flow for provider accounts.');
      navigate('/sign-in/provider', { replace: true });
      return;
    }

    // Handle unverified emails
    if (userData.email_verified === false) {
      navigate(isProvider ? '/providers/verify' : '/verify', { replace: true });
      return;
    }

    if (userData.phone_verified !== true || !userData.phone_number) {
      navigate('/verify-phone', { replace: true });
      return;
    }

    const redirectTo = authData?.data?.redirect_to;
    if (typeof redirectTo === 'string' && redirectTo.startsWith('/') && !redirectTo.startsWith('//')) {
      navigate(redirectTo, { replace: true });
      return;
    }

    // Role-based redirect to provider or patient sections
    if (isProvider) {
      if (isOnboardingComplete) {
        navigate('/provider/dashboard', { replace: true });
      } else {
        navigate('/welcome-provider', { replace: true });
      }
    } else {
      // Patient
      if (isOnboardingComplete) {
        localStorage.setItem('justLoggedIn', 'false');
        navigate('/booking-history', { replace: true });
      } else {
        localStorage.setItem('justLoggedIn', 'true');
        navigate('/patient/my-account', { replace: true });
      }
    }
  };

  const isValidIdentifier = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.includes('@')) {
      return /\S+@\S+\.\S+/.test(trimmed);
    }
    const digitsOnly = trimmed.replace(/[\s\-()]/g, '');
    return /^\+?\d{7,15}$/.test(digitsOnly);
  };

  const validateForm = () => {
    const newErrors: { email?: string; password?: string } = {};

    if (!formData.email.trim()) {
      newErrors.email = 'Email address or phone number is required';
    } else if (!isValidIdentifier(formData.email)) {
      newErrors.email = 'Please enter a valid email address or phone number';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => ({
        ...prev,
        [name]: undefined,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const trimmedIdentifier = formData.email.trim();
    const isEmailInput = trimmedIdentifier.includes('@');

    loginMutation.mutate(
      {
        identifier: isEmailInput ? trimmedIdentifier.toLowerCase() : trimmedIdentifier,
        ...(isEmailInput
          ? { email: trimmedIdentifier.toLowerCase() }
          : { phone_number: trimmedIdentifier }),
        password: formData.password,
      },
      {
        onSuccess: (data) => {
          handleSuccessfulAuth(data);
        },
        onError: () => {
          // Error toast is handled by useLogin hook
        },
      }
    );
  };

  const handleGoogleLogin = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const idToken = await user.getIdToken();

      oauthLoginMutation.mutate(
        {
          idToken: idToken,
          provider: 'google',
          email: user.email || '',
          name: user.displayName || '',
          photoURL: user.photoURL || '',
          phoneNumber: user.phoneNumber || '',
        },
        {
          onSuccess: (data) => {
            handleSuccessfulAuth(data);
          },
          onError: (error: any) => {
            console.error('OAuth login error:', error);
          },
        }
      );
    } catch (error: any) {
      console.error('Error during Google sign-in:', error);

      if (error.code === 'auth/popup-closed-by-user') {
        toast.error('Sign-in was cancelled. Please try again.');
      } else if (error.code === 'auth/popup-blocked') {
        toast.error('Popup was blocked. Please allow popups and try again.');
      } else {
        toast.error('An error occurred during Google sign-in. Please try again.');
      }
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const handoffCode = (params.get('handoff') || params.get('code') || '').trim();
    if (!handoffCode) {
      if (params.get('auth') === 'google') {
        params.delete('auth');
        const cleanSearch = params.toString();
        window.history.replaceState({}, '', `${location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${location.hash}`);
        setTimeout(() => {
          document.getElementById('google-signin-btn')?.focus();
          toast('Click "Continue with Google" to complete your sign-in.');
        }, 120);
      }
      return;
    }
    if (exchangedCodeRef.current === handoffCode) {
      return;
    }

    params.delete('handoff');
    params.delete('code');
    const cleanSearch = params.toString();
    const cleanUrl = `${location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${location.hash}`;

    const timer = window.setTimeout(() => {
      if (exchangedCodeRef.current === handoffCode) {
        return;
      }

      exchangedCodeRef.current = handoffCode;
      handledHandoffSuccessRef.current = false;
      window.history.replaceState({}, '', cleanUrl);

      handoffExchangeMutation.mutate(
        { code: handoffCode },
        {
          onSuccess: (data) => {
            if (!handledHandoffSuccessRef.current) {
              handledHandoffSuccessRef.current = true;
              handleSuccessfulAuth(data);
            }
          },
          onError: () => {
            // Toast error is handled by useExchangeHandoffToken
          },
        }
      );
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [location.search, location.pathname, location.hash]);

  useEffect(() => {
    if (
      handoffExchangeMutation.isSuccess &&
      handoffExchangeMutation.data &&
      !handledHandoffSuccessRef.current
    ) {
      handledHandoffSuccessRef.current = true;
      handleSuccessfulAuth(handoffExchangeMutation.data);
    }
  }, [handoffExchangeMutation.isSuccess, handoffExchangeMutation.data]);

  const params = new URLSearchParams(location.search);
  const isHandoff = Boolean(
    (params.get('handoff') || params.get('code') || '').trim() || exchangedCodeRef.current
  );
  if (isHandoff) {
    const failed = handoffExchangeMutation.isError ||
      (handoffExchangeMutation.isSuccess && !handoffExchangeMutation.data?.data?.token);
    return (
      <div className="grid min-h-[50vh] place-content-center gap-4 px-4 text-center">
        <p role={failed ? 'alert' : 'status'}>
          {failed ? 'Could not complete your sign-in. Please try again.' : 'Completing your sign-in?'}
        </p>
        {failed && <a className="underline" href={getWebsiteSignInUrl() ?? '/'}>Back to sign in</a>}
      </div>
    );
  }

  const isPending =
    loginMutation.isPending ||
    oauthLoginMutation.isPending ||
    handoffExchangeMutation.isPending;

  return (
    <div className="min-h-[calc(100vh-theme(spacing.16))] flex flex-col items-center justify-between bg-white px-4">
      <SEO
        title={isProviderPortal ? 'Provider Sign In' : 'Sign In'}
        description="Sign in to your ResQ Health account to access diagnostic test bookings, medical imaging results, and healthcare provider tools."
        canonicalPath={canonicalPath}
      />
      <div className="flex-1 w-full max-w-[480px] flex flex-col justify-center py-10 sm:py-14">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="font-bold text-[28px] sm:text-[32px] text-[#06202E] leading-tight">
            {isProviderPortal ? 'Sign in to your provider account' : 'Sign in to your account'}
          </h1>
        </div>

        {/* Google OAuth Button */}
        <button
          id="google-signin-btn"
          type="button"
          onClick={handleGoogleLogin}
          disabled={isPending}
          className="flex items-center justify-center w-full h-[44px] gap-3 rounded-[8px] border border-gray-300 p-2 hover:bg-gray-50 active:bg-gray-100 transition-colors font-medium text-sm text-gray-700 disabled:opacity-60 disabled:cursor-not-allowed mb-5 shadow-sm"
        >
          <img src={googleLogo} alt="Google" className="w-5 h-5" />
          <span>Continue with Google</span>
        </button>

        {/* Divider */}
        <div className="flex items-center w-full mb-6">
          <hr className="flex-1 border-t border-gray-200" />
          <span className="px-3 text-xs uppercase tracking-wider text-gray-400 font-medium">or</span>
          <hr className="flex-1 border-t border-gray-200" />
        </div>

        {/* Email / Phone & Password Form */}
        <form onSubmit={handleSubmit} className="flex flex-col w-full gap-4">
          <div className="flex flex-col">
            <label htmlFor="email" className="text-sm font-medium text-gray-700 mb-1.5">
              Email address or phone number
            </label>
            <input
              type="text"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="name@example.com or +234 801 234 5678"
              disabled={isPending}
              autoComplete="username"
              className={`w-full h-[42px] border rounded-[8px] px-3.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#06202E]/20 transition-all ${
                errors.email ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-[#06202E]'
              }`}
            />
            {errors.email && (
              <span className="text-red-500 text-xs mt-1">{errors.email}</span>
            )}
          </div>

          <div className="flex flex-col">
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="password" className="text-sm font-medium text-gray-700">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs text-gray-500 hover:text-[#06202E] underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="••••••••"
                disabled={isPending}
                autoComplete="current-password"
                className={`w-full h-[42px] border rounded-[8px] px-3.5 pr-11 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#06202E]/20 transition-all ${
                  errors.password ? 'border-red-500 focus:border-red-500' : 'border-gray-300 focus:border-[#06202E]'
                }`}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <AiOutlineEyeInvisible size={20} /> : <AiOutlineEye size={20} />}
              </button>
            </div>
            {errors.password && (
              <span className="text-red-500 text-xs mt-1">{errors.password}</span>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isPending}
            className={`w-full h-[44px] mt-2 rounded-[8px] font-semibold text-sm text-white transition-all shadow-sm ${
              isPending
                ? 'bg-gray-400 cursor-not-allowed'
                : 'bg-[#06202E] hover:bg-[#082a3d] active:scale-[0.99]'
            }`}
          >
            {isPending ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {/* Footer / Sign Up Switch */}
        <div className="mt-8 pt-6 border-t border-gray-100 text-center">
          <div className="flex flex-wrap items-center justify-center gap-x-1 text-sm text-gray-600">
            <span>Don't have an account yet?</span>
            <SignupChooser triggerClassName="text-[#06202E] font-semibold underline hover:opacity-80" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
