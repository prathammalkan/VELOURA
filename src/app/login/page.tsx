'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import Section from '@/components/ui/Section';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { useAuthStore, useToastStore } from '@/lib/store';
import { supabase } from '@/lib/supabase/client';

export default function Login() {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const login = useAuthStore((s) => s.login);
  const signup = useAuthStore((s) => s.signup);
  const pushToast = useToastStore((s) => s.push);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      if (mode === 'forgot') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/login`,
        });
        if (resetErr) {
          setError(resetErr.message);
        } else {
          setInfo('Password reset link sent if an account exists for that email.');
        }
        return;
      }

      if (mode === 'signup') {
        if (name.trim().length < 2) {
          setError('Please enter your full name.');
          return;
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters.');
          return;
        }
        const { error: signErr } = await signup(email.trim(), password, name.trim());
        if (signErr) {
          setError(signErr);
          return;
        }
        pushToast('Welcome to Veloura Luxury!');
        router.push('/account');
        return;
      }

      const { error: loginErr } = await login(email.trim(), password);
      if (loginErr) {
        setError(loginErr);
        return;
      }
      pushToast('Signed in successfully');
      const current = useAuthStore.getState().user;
      router.push(current?.is_admin ? '/admin' : '/account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Section className="py-16">
      <div className="max-w-md mx-auto bg-white p-8 sm:p-10 rounded-3xl border border-blush/30 shadow-sm">
        <h2 className="font-heading text-3xl mb-2 text-center text-primary">
          {mode === 'signup'
            ? 'Create Account'
            : mode === 'forgot'
              ? 'Reset Password'
              : 'Welcome Back'}
        </h2>
        <p className="text-center text-secondary text-sm mb-8">
          {mode === 'forgot'
            ? 'Enter your email to receive a secure reset link'
            : 'Access your Veloura orders, wishlist, and privileges'}
        </p>

        {error && (
          <p className="text-red-600 text-sm mb-4 text-center bg-red-50 border border-red-100 p-3 rounded-xl">
            {error}
          </p>
        )}
        {info && (
          <p className="text-emerald-700 text-sm mb-4 text-center bg-emerald-50 border border-emerald-100 p-3 rounded-xl">
            {info}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <Input
              label="Full Name"
              placeholder="Priya Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}

          <Input
            label="Email Address"
            placeholder="you@example.com"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          {mode !== 'forgot' && (
            <div className="relative">
              <Input
                label="Password"
                placeholder={mode === 'signup' ? 'Minimum 8 characters' : '••••••••'}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute right-3.5 top-9 text-secondary hover:text-primary cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading
              ? 'Please wait...'
              : mode === 'signup'
                ? 'Create Account'
                : mode === 'forgot'
                  ? 'Send Reset Link'
                  : 'Sign In'}
          </Button>
        </form>

        <div className="mt-6 space-y-2 text-center text-sm text-secondary">
          {mode === 'login' && (
            <>
              <p>
                New to Veloura?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                    setInfo('');
                  }}
                  className="text-gold font-medium hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                  setInfo('');
                }}
                className="text-xs text-secondary hover:text-gold cursor-pointer"
              >
                Forgot password?
              </button>
            </>
          )}

          {mode !== 'login' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfo('');
              }}
              className="text-gold font-medium hover:underline cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </Section>
  );
}
