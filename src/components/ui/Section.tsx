'use client';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface SectionProps {
  className?: string;
  children: ReactNode;
  title?: string;
  subtitle?: string;
  id?: string;
}

export default function Section({ className = '', children, title, subtitle, id }: SectionProps) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.55, ease: 'easeOut' }}
      className={`py-16 px-6 md:px-12 lg:px-20 max-w-7xl mx-auto ${className}`}
    >
      {(title || subtitle) && (
        <div className="text-center mb-12">
          {title && <h2 className="text-3xl md:text-4xl font-heading text-primary">{title}</h2>}
          {subtitle && <p className="text-secondary mt-3 max-w-xl mx-auto text-sm md:text-base">{subtitle}</p>}
        </div>
      )}
      {children}
    </motion.section>
  );
}
