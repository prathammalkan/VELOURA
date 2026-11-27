'use client';
import { useEffect } from 'react';
import { useAuthStore, useProductStore, useSettingsStore } from '@/lib/store';

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    useAuthStore.getState().initialize();
    useProductStore.getState().fetchProducts();
    useSettingsStore.getState().fetchSettings();
  }, []);

  return <>{children}</>;
}
