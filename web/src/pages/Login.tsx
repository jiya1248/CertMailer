import React, { useState, useEffect, useRef } from 'react';
import { authApi } from '../api';
import { Mail, Lock, LogIn, Award, ShieldCheck, Sparkles } from 'lucide-react';

interface DemoAccountConfig {
  enabled: boolean;
  email?: string;
  password?: string;
  name?: string;
}

interface LoginProps {
  allowSignup?: boolean;
  demoAccount?: DemoAccountConfig;
  onLoginSuccess: (user: any) => void;
  onSwitchToSignup: () => void;
  onSwitchToForgot: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const Login: React.FC<LoginProps> = ({
  allowSignup = true,
  demoAccount,
  onLoginSuccess,
  onSwitchToSignup,
  onSwitchToForgot,
  showToast,
}) => {
  const [email, setEmail] = useState(demoAccount?.enabled && demoAccount.email ? demoAccount.email : '');
  const [password, setPassword] = useState(demoAccount?.enabled && demoAccount.password ? demoAccount.password : '');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const userEditedRef = useRef(false);

  useEffect(() => {
    if (!userEditedRef.current && demoAccount?.enabled && demoAccount.email && demoAccount.password) {
      setEmail(demoAccount.email);
      setPassword(demoAccount.password);
    }
  }, [demoAccount?.enabled, demoAccount?.email, demoAccount?.password]);

  const isUsingDemoCredentials =
    Boolean(demoAccount?.enabled && demoAccount.email && demoAccount.password) &&
    email.trim().toLowerCase() === demoAccount!.email!.toLowerCase() &&
    password === demoAccount!.password;

  const handleUseOwnAccount = () => {
    userEditedRef.current = true;
    setEmail('');
    setPassword('');
    setErrorMessage(null);
  };

  const handleFillDemo = () => {
    if (!demoAccount?.email || !demoAccount.password) return;
    userEditedRef.current = false;
    setEmail(demoAccount.email);
    setPassword(demoAccount.password);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await authApi.login({ email: email.trim(), password });
      showToast('success', 'Logged in successfully', `Welcome back, ${res.user.name}`);
      onLoginSuccess(res.user);
    } catch (err: any) {
      const msg = err?.message || 'Unable to sign in. Please check your email and password.';
      setErrorMessage(msg);
      showToast('error', 'Login failed', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50/70 relative overflow-hidden">
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-brand-200/40 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-sky-200/30 rounded-full blur-3xl pointer-events-none" />

      <div className="bg-white w-full max-w-md p-5 xs:p-6 sm:p-10 rounded-2xl border border-slate-200/80 shadow-card-hover relative z-10 space-y-5 sm:space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-brand-700 to-brand-500 text-white mx-auto flex items-center justify-center shadow-sm">
            <Award className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Sign in to CertMailer</h1>
            <p className="text-xs text-slate-500 mt-1">
              Certificate Automation & Personalized Bulk Email Platform
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  userEditedRef.current = true;
                  setEmail(e.target.value);
                }}
                placeholder="you@example.com"
                className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition-all shadow-xs"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <button
                type="button"
                onClick={onSwitchToForgot}
                className="text-xs font-semibold text-brand-600 hover:text-brand-500 transition-colors"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  userEditedRef.current = true;
                  setPassword(e.target.value);
                }}
                placeholder="••••••••"
                className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition-all shadow-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all duration-150 text-sm mt-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>{loading ? 'Signing In...' : 'Sign In to Dashboard'}</span>
          </button>
        </form>

        {demoAccount?.enabled && demoAccount.email && demoAccount.password && (
          <div className="p-3 rounded-xl bg-brand-50/70 border border-brand-200/70 text-[11px] text-slate-600 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                <Sparkles className="w-3.5 h-3.5" />
                Demo Visitor Access Prefilled
              </span>
              {isUsingDemoCredentials ? (
                <button
                  type="button"
                  onClick={handleUseOwnAccount}
                  className="font-semibold text-brand-600 hover:text-brand-700 underline underline-offset-2"
                >
                  Use my own account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFillDemo}
                  className="font-semibold text-brand-600 hover:text-brand-700 underline underline-offset-2"
                >
                  Fill demo credentials
                </button>
              )}
            </div>
            <p className="text-slate-500 leading-relaxed">
              Tap <strong>Sign In to Dashboard</strong> to explore the isolated visitor demo workspace, or enter your existing account credentials above.
            </p>
          </div>
        )}

        {allowSignup && (
          <div className="text-center text-xs text-slate-500">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={onSwitchToSignup}
              className="font-semibold text-brand-600 hover:text-brand-500 transition-colors"
            >
              Create an account
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          <span>Isolated Multi-Tenant Workspace • Encrypted Credentials</span>
        </div>
      </div>
    </div>
  );
};
