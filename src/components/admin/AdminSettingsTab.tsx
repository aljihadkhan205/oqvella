import { useEffect, useState, type FormEvent } from 'react';
import { Check, HelpCircle } from 'lucide-react';
import { adminFetch } from '../../lib/adminApi.ts';
import type { StoreSettings } from '../../types/store.ts';

interface AdminSettingsTabProps {
  onUpdated: () => void;
}

export function AdminSettingsTab({ onUpdated }: AdminSettingsTabProps) {
  const [form, setForm] = useState<StoreSettings>({
    siteName: 'OQVELLA',
    logoUrl: '',
    announcementText: '',
    announcementEnabled: true,
    heroTitle: '',
    heroSubtitle: '',
    heroImageUrl: '',
    heroCtaText: 'SHOP NOW!',
    heroCtaLink: '/catalog',
    socialLinks: {},
    aliexpressTrackingId: '',
    targetCurrency: 'USD',
    targetLanguage: 'EN',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((r) => r.json() as Promise<{ settings?: StoreSettings }>)
      .then((data) => {
        if (data.settings) setForm(data.settings);
      })
      .catch(() => setError('Unable to load settings.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    setError('');
    try {
      const resp = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      if (!resp.ok) throw new Error('Save failed');
      setSavedNotice('Store settings saved.');
      onUpdated();
    } catch {
      setError('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-white rounded-[24px] animate-pulse" />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-[#AE8220]/20 rounded-[24px] p-6 sm:p-8 shadow-sm space-y-6"
      >
        <h2 className="text-2xl font-bold text-[#AE8220]">Storefront &amp; Affiliate Settings</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#2B2721] mb-1.5">Brand Name</label>
            <input
              type="text"
              required
              value={form.siteName}
              onChange={(e) => setForm({ ...form, siteName: e.target.value })}
              className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
              Logo Image URL (optional)
            </label>
            <input
              type="text"
              value={form.logoUrl}
              onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
              placeholder="Leave blank for gold book icon"
              className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
            />
          </div>
        </div>

        {/* Announcement */}
        <div className="pt-4 border-t border-[#AE8220]/15 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#2B2721]">Announcement Bar Text</label>
            <label className="inline-flex items-center gap-2 text-xs text-[#2B2721] cursor-pointer">
              <input
                type="checkbox"
                checked={form.announcementEnabled}
                onChange={(e) => setForm({ ...form, announcementEnabled: e.target.checked })}
                className="accent-[#AE8220]"
              />
              <span>Visible</span>
            </label>
          </div>
          <input
            type="text"
            value={form.announcementText}
            onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
            className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
          />
        </div>

        {/* Hero Banner */}
        <div className="pt-4 border-t border-[#AE8220]/15 space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#AE8220]">
            Hero Banner
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Hero Headline
              </label>
              <input
                type="text"
                value={form.heroTitle}
                onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Hero Subtitle
              </label>
              <textarea
                rows={2}
                value={form.heroSubtitle}
                onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Hero Photo URL
              </label>
              <input
                type="text"
                value={form.heroImageUrl}
                onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                CTA Button Text
              </label>
              <input
                type="text"
                value={form.heroCtaText}
                onChange={(e) => setForm({ ...form, heroCtaText: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                CTA Link Path
              </label>
              <input
                type="text"
                value={form.heroCtaLink}
                onChange={(e) => setForm({ ...form, heroCtaLink: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721]"
              />
            </div>
          </div>
        </div>

        {/* AliExpress & Social */}
        <div className="pt-4 border-t border-[#AE8220]/15 space-y-4">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#AE8220]">
            AliExpress &amp; Localization
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Tracking ID
              </label>
              <input
                type="text"
                value={form.aliexpressTrackingId || ''}
                onChange={(e) => setForm({ ...form, aliexpressTrackingId: e.target.value })}
                placeholder="oqvella_default"
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs tabular-nums text-[#2B2721]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Target Currency
              </label>
              <select
                value={form.targetCurrency}
                onChange={(e) => setForm({ ...form, targetCurrency: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="CAD">CAD</option>
                <option value="AUD">AUD</option>
                <option value="BDT">BDT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Target Language
              </label>
              <select
                value={form.targetLanguage}
                onChange={(e) => setForm({ ...form, targetLanguage: e.target.value })}
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              >
                <option value="EN">EN</option>
                <option value="ES">ES</option>
                <option value="FR">FR</option>
                <option value="DE">DE</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Instagram URL
              </label>
              <input
                type="url"
                value={form.socialLinks?.instagram || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialLinks: { ...form.socialLinks, instagram: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Pinterest URL
              </label>
              <input
                type="url"
                value={form.socialLinks?.pinterest || ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    socialLinks: { ...form.socialLinks, pinterest: e.target.value },
                  })
                }
                className="w-full px-3.5 py-2 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              />
            </div>
          </div>
        </div>

        <div className="pt-3 flex items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#AE8220] text-[#FBF7EF] text-xs font-bold rounded-[8px] hover:bg-[#966E18] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#AE8220]">
              <Check className="w-4 h-4" />
              {savedNotice}
            </span>
          )}
          {error && <span className="text-xs font-bold text-red-700">{error}</span>}
        </div>
      </form>

      {/* Owner Bangla Setup Guide */}
      <aside className="lg:col-span-4 bg-white border border-[#AE8220]/20 rounded-[24px] p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-[#AE8220]">
          <HelpCircle className="w-4 h-4" />
          <h3 className="text-xl font-bold text-[#AE8220]">AliExpress API গাইড (বাংলা)</h3>
        </div>
        <ol className="space-y-3 text-xs text-[#2B2721] leading-relaxed list-decimal list-inside">
          <li>
            <strong>AliExpress Portals:</strong>{' '}
            <code className="text-[#AE8220]">portals.aliexpress.com</code>-এ সাইন ইন করে Affiliate
            অ্যাকাউন্ট চালু করুন এবং আপনার <strong>Tracking ID</strong> তৈরি করুন।
          </li>
          <li>
            <strong>Open Platform App:</strong>{' '}
            <code className="text-[#AE8220]">openservice.aliexpress.com</code>-এ Affiliate API অ্যাপ
            তৈরি করে <strong>App Key</strong> ও <strong>App Secret</strong> সংগ্রহ করুন।
          </li>
          <li>
            <strong>Secrets যোগ করুন:</strong> AI Studio Secrets বা Vercel / Netlify Environment Variables-এ{' '}
            <code className="text-[#AE8220]">ALIEXPRESS_APP_KEY</code>,{' '}
            <code className="text-[#AE8220]">ALIEXPRESS_APP_SECRET</code>,{' '}
            <code className="text-[#AE8220]">ALIEXPRESS_TRACKING_ID</code>,{' '}
            <code className="text-[#AE8220]">ADMIN_EMAILS</code>,{' '}
            <code className="text-[#AE8220]">ADMIN_PASSWORD</code>,{' '}
            <code className="text-[#AE8220]">SESSION_SECRET</code> এবং{' '}
            <code className="text-[#AE8220]">CRON_SECRET</code> সেট করুন।
          </li>
          <li>
            <strong>Manual Mode:</strong> API কী না থাকলেও আপনি পণ্যের তথ্য ও আপনার অ্যাফিলিয়েট
            লিংক সরাসরি হাতে বসিয়ে পাবলিশ করতে পারবেন।
          </li>
        </ol>
      </aside>
    </div>
  );
}
