'use client';
import { useState } from 'react';
import Link from 'next/link';
import Section from '@/components/ui/Section';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';

export default function UnsubscribePage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleUnsubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/newsletter/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not process unsubscribe request.');
      } else {
        setMessage(json.message);
        setEmail('');
      }
    } catch {
      setError('Network error while processing your request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Section
      title="Newsletter Preferences"
      subtitle="Withdraw consent from Veloura Privé promotional communications at any time."
    >
      <div className="max-w-md mx-auto bg-white p-8 rounded-3xl border border-blush/30 shadow-sm space-y-5">
        {message && (
          <p className="text-emerald-700 text-sm bg-emerald-50 border border-emerald-100 p-3 rounded-xl">
            {message}
          </p>
        )}
        {error && (
          <p className="text-red-600 text-sm bg-red-50 border border-red-100 p-3 rounded-xl">
            {error}
          </p>
        )}
        <form onSubmit={handleUnsubscribe} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Updating...' : 'Unsubscribe'}
          </Button>
        </form>
        <p className="text-xs text-secondary text-center">
          Transactional order updates are unaffected. View our{' '}
          <Link href="/privacy" className="text-gold underline">Privacy Policy</Link>.
        </p>
      </div>
    </Section>
  );
}
