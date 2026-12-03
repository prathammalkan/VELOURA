import { useId, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export default function Input({ className = '', label, error, id, ...props }: InputProps) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs uppercase tracking-wider text-secondary mb-1.5 font-medium">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full bg-white border ${error ? 'border-red-400' : 'border-gray-200'} rounded-[12px] px-4 py-3 text-primary placeholder:text-secondary/50 focus:outline-none focus:border-gold focus:ring-1 focus:ring-gold transition-colors ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}
