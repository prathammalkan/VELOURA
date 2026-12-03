'use client';
import { useSettingsStore } from '@/lib/store';

export default function AnnouncementBar() {
  const announcementText = useSettingsStore((s) => s.settings.announcement_text);
  const maintenanceMode = useSettingsStore((s) => s.settings.maintenance_mode);

  return (
    <>
      <div className="bg-primary text-ivory text-center py-2 px-4 text-xs sm:text-sm font-medium tracking-wide border-b border-gold/20">
        <span className="text-gold mr-2">✦</span>
        {announcementText}
        <span className="text-gold ml-2">✦</span>
      </div>
      {maintenanceMode && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 text-center py-2 px-4 text-xs font-medium"
        >
          Atelier Notice: Scheduled maintenance is underway — browsing remains open and concierge orders may take slightly longer to verify.
        </div>
      )}
    </>
  );
}
