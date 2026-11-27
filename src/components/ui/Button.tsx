'use client';
import { motion, type HTMLMotionProps } from 'framer-motion';
import type { ReactNode } from 'react';

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
}

export default function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const sizes = {
    sm: 'px-4 py-2 text-sm rounded-[12px]',
    md: 'px-6 py-3 text-sm md:text-base rounded-[14px]',
    lg: 'px-8 py-4 text-base rounded-[14px]',
  };

  const styles = {
    primary: 'bg-gold text-white hover:brightness-110 shadow-sm',
    secondary: 'bg-transparent border border-gold text-gold hover:bg-gold hover:text-white',
    ghost: 'bg-transparent border border-white/80 text-white hover:bg-white hover:text-primary',
    danger: 'bg-red-500 text-white hover:bg-red-600 shadow-sm',
  };

  return (
    <motion.button
      whileHover={disabled ? undefined : { scale: 1.02 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 400, damping: 20 }}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizes[size]} ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  );
}
