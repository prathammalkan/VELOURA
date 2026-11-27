'use client';
import { useSettingsStore } from '@/lib/store';

export default function AnnouncementBar() {
  const announcementText = useSettingsStore((s) => s.settings.announcement_text);

  return (
    <div className="bg-primary text-ivory text-center py-2 px-4 text-xs sm:text-sm font-medium tracking-wide border-b border-gold/20">
      <span className="text-gold mr-2">✦</span>
      {announcementText}
      <span className="text-gold ml-2">✦</span>
    </div>
  );
}
