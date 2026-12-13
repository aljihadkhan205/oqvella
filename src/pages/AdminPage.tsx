import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckSquare,
  Download,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminFetch } from '../lib/adminApi.ts';
import type {
  AdminMessageItem,
  AdminSubscriberItem,
  ProductItem,
} from '../types/store.ts';
import { formatMoney } from '../components/ProductCard.tsx';
import { SeoHead } from '../components/SeoHead.tsx';
import { ProductEditorModal } from '../components/admin/ProductEditorModal.tsx';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab.tsx';

type AdminTab = 'dashboard' | 'products' | 'messages' | 'subscribers' | 'settings';

interface DashboardData {
  stats: {
    totalProducts: number;
    publishedProducts: number;
    unavailableProducts: number;
    totalSubscribers: number;
    totalMessages: number;
    sampleProductCount: number;
    clicksToday: number;
    clicks7Days: number;
    clicks30Days: number;
  };
  topClickedProducts: Array<{
    id: number;
    title: string;
    slug: string;
    status: string;
    clickCount: number;
  }>;
  unavailableItems: Array<{
    id: number;
    title: string;
    slug: string;
    priceUpdatedAt: string;
  }>;
}

interface ConfirmState {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}

interface AdminPageProps {
  onStorefrontUpdated: () => void;
}

export function AdminPage({ onStorefrontUpdated }: AdminPageProps) {
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [apiFlags, setApiFlags] = useState({
    aliexpressConfigured: false,
    trackingIdConfigured: false,
  });

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [productsList, setProductsList] = useState<ProductItem[]>([]);
  const [messagesList, setMessagesList] = useState<AdminMessageItem[]>([]);
  const [subscribersList, setSubscribersList] = useState<AdminSubscriberItem[]>([]);

  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const checkSession = useCallback(async () => {
    try {
      const resp = await adminFetch('/api/admin/session');
      if (!resp.ok) {
        setAdminEmail(null);
        return;
      }
      const data = (await resp.json()) as {
        authenticated: boolean;
        email: string | null;
        needsInitialSetup: boolean;
        defaultAdminEmail?: string;
        aliexpressConfigured: boolean;
        trackingIdConfigured: boolean;
      };
      setNeedsInitialSetup(Boolean(data.needsInitialSetup));
      if (data.defaultAdminEmail && !loginEmail) {
        setLoginEmail(data.defaultAdminEmail);
      }
      setApiFlags({
        aliexpressConfigured: data.aliexpressConfigured,
        trackingIdConfigured: data.trackingIdConfigured,
      });
      setAdminEmail(data.authenticated ? data.email : null);
    } catch {
      setAdminEmail(null);
    } finally {
      setAuthChecking(false);
    }
  }, [loginEmail]);

  const loadAdminData = useCallback(async () => {
    try {
      const [dashResp, prodResp, msgResp, subResp] = await Promise.all([
        adminFetch('/api/admin/dashboard'),
        adminFetch(
          `/api/admin/products?q=${encodeURIComponent(searchQ)}&status=${encodeURIComponent(statusFilter)}`,
        ),
        adminFetch('/api/admin/messages'),
        adminFetch('/api/admin/subscribers'),
      ]);

      if (dashResp.status === 401) {
        setAdminEmail(null);
        return;
      }

      if (dashResp.ok) setDashboard((await dashResp.json()) as DashboardData);
      if (prodResp.ok) {
        const pData = (await prodResp.json()) as { items: ProductItem[] };
        setProductsList(pData.items);
      }
      if (msgResp.ok) {
        const mData = (await msgResp.json()) as { items: AdminMessageItem[] };
        setMessagesList(mData.items);
      }
      if (subResp.ok) {
        const sData = (await subResp.json()) as { items: AdminSubscriberItem[] };
        setSubscribersList(sData.items);
      }
    } catch {
      // Ignore transient errors when signed out
    }
  }, [searchQ, statusFilter]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (adminEmail) {
      loadAdminData();
    }
  }, [adminEmail, loadAdminData]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (needsInitialSetup && loginPassword !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = needsInitialSetup ? '/api/admin/setup' : '/api/admin/login';
      const resp = await adminFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        email?: string;
        error?: string;
      };
      if (!resp.ok) {
        setAuthError(data.error || 'Sign-in could not be completed.');
        return;
      }
      setLoginPassword('');
      setConfirmPassword('');
      setNeedsInitialSetup(false);
      await checkSession();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await adminFetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setAdminEmail(null);
    setDashboard(null);
    setProductsList([]);
    setMessagesList([]);
    setSubscribersList([]);
  };

  const handleTriggerSync = async () => {
    setSyncing(true);
    setSyncResult('');
    setActionError('');
    try {
      const resp = await adminFetch('/api/admin/sync-prices', { method: 'POST' });
      const data = (await resp.json()) as {
        checked: number;
        updated: number;
        unavailable: number;
        skippedReason?: string;
        error?: string;
      };
      if (!resp.ok) {
        setActionError(data.error || 'Price sync failed.');
        return;
      }
      if (data.skippedReason) {
        setSyncResult(data.skippedReason);
      } else {
        setSyncResult(
          `Checked ${data.checked} items · Updated ${data.updated} · Unavailable ${data.unavailable}`,
        );
      }
      loadAdminData();
    } catch {
      setActionError('Price sync failed due to a network error.');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleProduct = async (
    id: number,
    patch: { status?: 'published' | 'draft'; isFeatured?: boolean },
  ) => {
    setActionError('');
    try {
      const resp = await adminFetch(`/api/admin/products/${id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        setActionError(data.error || 'Could not update product status.');
        return;
      }
      await loadAdminData();
      onStorefrontUpdated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update product status.');
    }
  };

  const requestDeleteProduct = (prod: ProductItem) => {
    setConfirmState({
      title: 'Delete Product?',
      body: `Are you sure you want to permanently delete "${prod.title}"? This action cannot be undone.`,
      confirmLabel: 'Delete Product',
      onConfirm: async () => {
        setActionError('');
        const resp = await adminFetch(`/api/admin/products/${prod.id}`, { method: 'DELETE' });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Failed to delete product.');
        }
        setSelectedIds((prev) => prev.filter((x) => x !== prod.id));
        await loadAdminData();
        onStorefrontUpdated();
      },
    });
  };

  const requestBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const countToDelete = selectedIds.length;
    setConfirmState({
      title: `Delete ${countToDelete} Selected Products?`,
      body: `This will permanently remove ${countToDelete} selected product(s) and their click logs. This cannot be undone.`,
      confirmLabel: `Delete ${countToDelete} Products`,
      onConfirm: async () => {
        setActionError('');
        const resp = await adminFetch('/api/admin/products/bulk-delete', {
          method: 'POST',
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Bulk delete failed.');
        }
        setSelectedIds([]);
        await loadAdminData();
        onStorefrontUpdated();
      },
    });
  };

  const requestRemoveSamples = () => {
    const sampleCount = dashboard?.stats.sampleProductCount ?? 0;
    if (sampleCount <= 0) return;
    setConfirmState({
      title: 'Remove Sample Placeholder Products?',
      body: `This one-time action removes only the ${sampleCount} pre-seeded placeholder products (with AliExpress search URLs) and leaves any products you added untouched.`,
      confirmLabel: 'Remove Sample Products',
      onConfirm: async () => {
        setActionError('');
        setActionNotice('');
        const resp = await adminFetch('/api/admin/sample-products/remove', { method: 'POST' });
        const data = (await resp.json().catch(() => ({}))) as {
          removedCount?: number;
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to remove sample products.');
        }
        setActionNotice(`Removed ${data.removedCount ?? 0} placeholder sample product(s).`);
        await loadAdminData();
        onStorefrontUpdated();
      },
    });
  };

  const requestDeleteMessage = (msg: AdminMessageItem) => {
    setConfirmState({
      title: 'Delete Contact Message?',
      body: `Remove the message from ${msg.name} (${msg.email})?`,
      confirmLabel: 'Delete Message',
      onConfirm: async () => {
        setActionError('');
        const resp = await adminFetch(`/api/admin/messages/${msg.id}`, { method: 'DELETE' });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Failed to delete message.');
        }
        await loadAdminData();
      },
    });
  };

  const requestDeleteSubscriber = (sub: AdminSubscriberItem) => {
    setConfirmState({
      title: 'Remove Subscriber?',
      body: `Remove ${sub.email} from the subscriber list?`,
      confirmLabel: 'Remove Subscriber',
      onConfirm: async () => {
        setActionError('');
        const resp = await adminFetch(`/api/admin/subscribers/${sub.id}`, { method: 'DELETE' });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Failed to remove subscriber.');
        }
        await loadAdminData();
      },
    });
  };

  const handleExportSubscribersCsv = async () => {
    setActionError('');
    try {
      const resp = await adminFetch('/api/admin/subscribers/export.csv');
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        setActionError(data.error || 'Failed to export subscribers CSV.');
        return;
      }
      const csvText = await resp.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'oqvella-subscribers.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not download CSV.');
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  if (authChecking) {
    return (
      <div className="max-w-4xl mx-auto px-5 py-28 text-center text-sm text-[#5C5549]">
        Verifying administrator session...
      </div>
    );
  }

  if (!adminEmail) {
    return (
      <div className="max-w-md mx-auto px-5 py-20">
        <SeoHead
          title="Admin Sign In — OQVELLA"
          description="Protected OQVELLA administration portal."
        />
        <div className="bg-white border border-[#AE8220]/25 rounded-[24px] p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-[12px] bg-[#FBF7EF] border border-[#AE8220]/30 flex items-center justify-center text-[#AE8220]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#AE8220]">
              Protected Portal
            </p>
            <h1 className="text-3xl font-bold text-[#AE8220]">
              {needsInitialSetup ? 'Claim Admin Access' : 'OQVELLA Admin'}
            </h1>
            <p className="text-sm text-[#2B2721] leading-relaxed">
              {needsInitialSetup
                ? 'Set your first administrator password below (minimum 8 characters), or configure ADMIN_PASSWORD in your environment Secrets.'
                : 'Sign in with your authorized administrator email and password.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                Administrator Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                {needsInitialSetup ? 'Choose Admin Password' : 'Password'}
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-[#AE8220] absolute left-3 pointer-events-none" />
                <input
                  type="password"
                  required
                  minLength={needsInitialSetup ? 8 : 1}
                  autoComplete={needsInitialSetup ? 'new-password' : 'current-password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3.5 py-2.5 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
                />
              </div>
            </div>

            {needsInitialSetup && (
              <div>
                <label className="block text-xs font-bold text-[#2B2721] mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-[#FBF7EF] border border-[#AE8220]/25 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
                />
              </div>
            )}

            {authError && <p className="text-xs text-red-700 font-bold">{authError}</p>}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 px-5 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] hover:bg-[#966E18] disabled:opacity-60 transition-colors"
            >
              {authSubmitting
                ? 'Verifying...'
                : needsInitialSetup
                  ? 'Save Admin Password & Sign In'
                  : 'Sign In'}
            </button>
          </form>

          <Link to="/" className="block text-center text-xs text-[#5C5549] hover:text-[#AE8220]">
            ← Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 space-y-8">
      <SeoHead
        title="Admin Console — OQVELLA"
        description="Manage products, imports, messages, subscribers, settings, and click analytics."
      />

      {/* Top Admin Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#AE8220]/20">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#AE8220] font-bold">
            Store Administration · {adminEmail}
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold text-[#AE8220] mt-1">
            Catalog &amp; Affiliate Console
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#AE8220] text-[#FBF7EF] text-xs font-bold rounded-[8px] hover:bg-[#966E18] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Import / Add Product</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-[#AE8220]/25 text-xs font-bold text-[#2B2721] hover:border-[#AE8220] rounded-[8px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Global Action Errors / Notices */}
      {actionError && (
        <div className="p-4 bg-[#FDF1ED] border border-red-300 rounded-[12px] flex items-center justify-between gap-3 text-xs text-[#9E3A24] font-bold">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError('')}
            aria-label="Dismiss error"
            className="p-1 hover:text-red-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div className="p-4 bg-white border border-[#AE8220]/30 rounded-[12px] flex items-center justify-between gap-3 text-xs text-[#2B2721] font-bold">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice('')}
            aria-label="Dismiss notice"
            className="p-1 hover:text-[#AE8220]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#AE8220]/15 pb-3">
        {(
          [
            ['dashboard', 'Dashboard'],
            ['products', `Products (${dashboard?.stats.totalProducts ?? productsList.length})`],
            ['messages', `Messages (${dashboard?.stats.totalMessages ?? messagesList.length})`],
            [
              'subscribers',
              `Subscribers (${dashboard?.stats.totalSubscribers ?? subscribersList.length})`,
            ],
            ['settings', 'Settings & Guide'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-5 py-2 text-xs font-bold rounded-[8px] transition-colors ${
              activeTab === key
                ? 'bg-[#AE8220] text-[#FBF7EF]'
                : 'bg-white border border-[#AE8220]/20 text-[#2B2721] hover:border-[#AE8220]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* One-time sample cleanup banner when legacy sample rows still exist */}
      {dashboard && dashboard.stats.sampleProductCount > 0 && (
        <div className="p-4 bg-white border border-[#AE8220]/40 rounded-[16px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2B2721]">
          <div>
            <p className="font-bold text-[#AE8220]">
              {dashboard.stats.sampleProductCount} Pre-Seeded Sample Product(s) Detected
            </p>
            <p className="text-[#5C5549] mt-0.5">
              These placeholder items link to generic AliExpress search pages and earn no
              commission. Remove them with one click without touching products you added.
            </p>
          </div>
          <button
            type="button"
            onClick={requestRemoveSamples}
            className="px-4 py-2 bg-[#FDF1ED] border border-red-300 text-red-800 font-bold rounded-[8px] hover:bg-red-100 whitespace-nowrap shrink-0"
          >
            Remove Sample Products ({dashboard.stats.sampleProductCount})
          </button>
        </div>
      )}

      {/* DASHBOARD TAB */}
      {activeTab === 'dashboard' && dashboard && (
        <div className="space-y-8">
          {!apiFlags.aliexpressConfigured && (
            <div className="p-4 bg-white border border-[#AE8220]/30 rounded-[16px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#2B2721]">
              <span>
                AliExpress Open Platform API keys are not set yet —{' '}
                <strong>Manual Mode</strong> is active for adding products, or add{' '}
                <code className="text-[#AE8220]">ALIEXPRESS_APP_KEY</code> &amp;{' '}
                <code className="text-[#AE8220]">ALIEXPRESS_APP_SECRET</code> in Secrets.
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="text-[#AE8220] font-bold underline whitespace-nowrap text-left"
              >
                View Bangla Setup Guide →
              </button>
            </div>
          )}

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 bg-white border border-[#AE8220]/20 rounded-[24px] shadow-sm">
              <p className="text-xs text-[#5C5549]">Products</p>
              <p className="tabular-nums text-2xl font-bold text-[#AE8220] mt-1">
                {dashboard.stats.totalProducts}
              </p>
              <p className="text-xs text-[#5C5549] mt-1 tabular-nums">
                {dashboard.stats.publishedProducts} published
              </p>
            </div>

            <div className="p-5 bg-white border border-[#AE8220]/20 rounded-[24px] shadow-sm">
              <p className="text-xs text-[#5C5549]">Clicks Today</p>
              <p className="tabular-nums text-2xl font-bold text-[#AE8220] mt-1">
                {dashboard.stats.clicksToday}
              </p>
              <p className="text-xs text-[#5C5549] mt-1">Outbound /go redirects</p>
            </div>

            <div className="p-5 bg-white border border-[#AE8220]/20 rounded-[24px] shadow-sm">
              <p className="text-xs text-[#5C5549]">Clicks (7 Days / 30 Days)</p>
              <p className="tabular-nums text-2xl font-bold text-[#2B2721] mt-1">
                {dashboard.stats.clicks7Days}{' '}
                <span className="text-sm text-[#5C5549]">/ {dashboard.stats.clicks30Days}</span>
              </p>
              <p className="text-xs text-[#5C5549] mt-1 tabular-nums">
                {dashboard.stats.totalSubscribers} subscribers · {dashboard.stats.totalMessages}{' '}
                messages
              </p>
            </div>

            <div className="p-5 bg-white border border-[#AE8220]/20 rounded-[24px] shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#5C5549]">Freshness Sync</p>
                <p className="tabular-nums text-2xl font-bold text-[#2B2721] mt-1">
                  {dashboard.stats.unavailableProducts} flagged
                </p>
              </div>
              <button
                type="button"
                disabled={syncing}
                onClick={handleTriggerSync}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#AE8220] hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Checking prices...' : 'Refresh Prices Now'}</span>
              </button>
            </div>
          </div>

          {syncResult && (
            <p className="text-xs font-bold text-[#AE8220] bg-white border border-[#AE8220]/30 px-4 py-2.5 rounded-[8px]">
              {syncResult}
            </p>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Top Clicked Products */}
            <div className="lg:col-span-7 bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-[#AE8220]/15">
                <h2 className="text-xl font-bold text-[#AE8220]">Top Clicked Objects</h2>
              </div>
              {dashboard.topClickedProducts.length === 0 ? (
                <p className="p-5 text-xs text-[#5C5549]">
                  No products yet. Click &quot;Import / Add Product&quot; to add your first item.
                </p>
              ) : (
                <div className="divide-y divide-[#AE8220]/12">
                  {dashboard.topClickedProducts.map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/product/${item.slug}`}
                          className="text-sm font-bold text-[#2B2721] hover:text-[#AE8220] truncate block"
                        >
                          {item.title}
                        </Link>
                        <span className="text-xs text-[#5C5549]">{item.status}</span>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-[#AE8220] shrink-0">
                        {item.clickCount} clicks
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Unavailable Flag Panel */}
            <div className="lg:col-span-5 bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-[#AE8220]/15 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#AE8220]" />
                <h2 className="text-xl font-bold text-[#AE8220]">Availability Alerts</h2>
              </div>
              {dashboard.unavailableItems.length === 0 ? (
                <p className="p-5 text-xs text-[#5C5549]">
                  All tracked products are currently marked available.
                </p>
              ) : (
                <div className="divide-y divide-[#AE8220]/12">
                  {dashboard.unavailableItems.map((item) => (
                    <div key={item.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#2B2721] truncate">{item.title}</p>
                        <p className="text-xs text-red-700">Flagged unavailable</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const match = productsList.find((p) => p.id === item.id);
                          if (match) {
                            setEditingProduct(match);
                            setEditorOpen(true);
                          }
                        }}
                        className="text-xs font-bold text-[#AE8220] underline shrink-0"
                      >
                        Review
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PRODUCTS TAB */}
      {activeTab === 'products' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-[#AE8220] absolute left-3" />
                <input
                  type="search"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Filter by title..."
                  className="pl-9 pr-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-[#AE8220]/25 rounded-[8px] text-xs text-[#2B2721]"
              >
                <option value="">All Statuses</option>
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={requestBulkDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#FDF1ED] border border-red-300 text-xs font-bold text-red-800 rounded-[8px] hover:bg-red-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedIds.length})</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-[#AE8220]/20 rounded-[24px] overflow-x-auto shadow-sm">
            {productsList.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5C5549] space-y-3">
                <p>No products found. Add your first product manually or via AliExpress link.</p>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setEditorOpen(true);
                  }}
                  className="px-4 py-2 bg-[#AE8220] text-[#FBF7EF] font-bold rounded-[8px]"
                >
                  Add First Product
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead>
                  <tr className="border-b border-[#AE8220]/15 text-xs uppercase tracking-wider text-[#5C5549]">
                    <th className="p-4 w-10"></th>
                    <th className="p-4">Product</th>
                    <th className="p-4">Price</th>
                    <th className="p-4">Clicks</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Featured</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#AE8220]/12 text-xs">
                  {productsList.map((prod) => {
                    const checked = selectedIds.includes(prod.id);
                    return (
                      <tr key={prod.id} className="hover:bg-[#FBF7EF]">
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => toggleSelect(prod.id)}
                            aria-label={`Select ${prod.title}`}
                            className="text-[#5C5549] hover:text-[#AE8220]"
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-[#AE8220]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-9 bg-[#F4EDE0] rounded-[6px] overflow-hidden shrink-0">
                              {prod.primaryImage && (
                                <img
                                  src={prod.primaryImage}
                                  alt={prod.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0 max-w-xs">
                              <p className="text-[#2B2721] font-bold truncate">{prod.title}</p>
                              {!prod.isAvailable && (
                                <span className="text-[11px] text-red-700">Unavailable</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="p-4 tabular-nums font-bold text-[#2B2721]">
                          {formatMoney(prod.price, prod.currency)}
                        </td>
                        <td className="p-4 tabular-nums text-[#2B2721]">
                          {prod.clickCount ?? 0}
                        </td>
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleProduct(prod.id, {
                                status: prod.status === 'published' ? 'draft' : 'published',
                              })
                            }
                            className={`px-3 py-1 rounded-[8px] border text-xs font-bold ${
                              prod.status === 'published'
                                ? 'border-[#AE8220] text-[#AE8220] bg-[#FBF7EF]'
                                : 'border-[#5C5549]/30 text-[#5C5549]'
                            }`}
                          >
                            {prod.status === 'published' ? 'Published' : 'Draft'}
                          </button>
                        </td>
                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleProduct(prod.id, { isFeatured: !prod.isFeatured })
                            }
                            className={`text-xs font-bold ${
                              prod.isFeatured ? 'text-[#AE8220]' : 'text-[#5C5549]/60'
                            }`}
                          >
                            {prod.isFeatured ? 'Featured' : 'Standard'}
                          </button>
                        </td>
                        <td className="p-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(prod);
                                setEditorOpen(true);
                              }}
                              aria-label="Edit product"
                              className="p-1.5 text-[#AE8220] hover:text-[#966E18]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteProduct(prod)}
                              aria-label="Delete product"
                              className="p-1.5 text-red-700 hover:text-red-900"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* MESSAGES TAB */}
      {activeTab === 'messages' && (
        <div className="bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-[#AE8220]/15 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#AE8220]" />
              <h2 className="text-xl font-bold text-[#AE8220]">Contact Inquiries</h2>
            </div>
            <span className="text-xs text-[#5C5549] tabular-nums">
              {messagesList.length} total
            </span>
          </div>
          {messagesList.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#5C5549]">
              No contact messages have been submitted yet.
            </p>
          ) : (
            <div className="divide-y divide-[#AE8220]/15">
              {messagesList.map((msg) => (
                <div key={msg.id} className="p-6 space-y-2 hover:bg-[#FBF7EF]/60">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#2B2721]">{msg.name}</p>
                      <a
                        href={`mailto:${msg.email}`}
                        className="text-xs text-[#AE8220] hover:underline"
                      >
                        {msg.email}
                      </a>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#5C5549] tabular-nums">
                        {new Date(msg.createdAt).toLocaleString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => requestDeleteMessage(msg)}
                        aria-label="Delete message"
                        className="p-1.5 text-red-700 hover:text-red-900"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-[#2B2721] whitespace-pre-line leading-relaxed pt-1">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBSCRIBERS TAB */}
      {activeTab === 'subscribers' && (
        <div className="bg-white border border-[#AE8220]/20 rounded-[24px] overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-[#AE8220]/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#AE8220]" />
              <h2 className="text-xl font-bold text-[#AE8220]">Email Subscribers</h2>
              <span className="text-xs text-[#5C5549] tabular-nums">
                ({subscribersList.length})
              </span>
            </div>
            <button
              type="button"
              disabled={subscribersList.length === 0}
              onClick={handleExportSubscribersCsv}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#AE8220] text-[#FBF7EF] text-xs font-bold rounded-[8px] hover:bg-[#966E18] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          {subscribersList.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#5C5549]">
              No email subscribers yet.
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#AE8220]/15 text-xs uppercase tracking-wider text-[#5C5549]">
                  <th className="p-4">Email</th>
                  <th className="p-4">Subscribed</th>
                  <th className="p-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#AE8220]/12 text-xs">
                {subscribersList.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#FBF7EF]/60">
                    <td className="p-4 font-bold text-[#2B2721]">{sub.email}</td>
                    <td className="p-4 text-[#5C5549] tabular-nums">
                      {new Date(sub.subscribedAt).toLocaleString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="p-4 text-right">
                      <button
                        type="button"
                        onClick={() => requestDeleteSubscriber(sub)}
                        aria-label={`Remove ${sub.email}`}
                        className="p-1.5 text-red-700 hover:text-red-900"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* SETTINGS TAB */}
      {activeTab === 'settings' && <AdminSettingsTab onUpdated={onStorefrontUpdated} />}

      {/* Product Editor Modal */}
      {editorOpen && (
        <ProductEditorModal
          product={editingProduct}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            loadAdminData();
            onStorefrontUpdated();
          }}
        />
      )}

      {/* In-App Confirmation Dialog */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-[#FBF7EF] border border-[#AE8220]/30 rounded-[24px] p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-xl font-bold text-[#AE8220]">{confirmState.title}</h3>
            <p className="text-sm text-[#2B2721] leading-relaxed">{confirmState.body}</p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-bold border border-[#AE8220]/30 text-[#5C5549] rounded-[8px] hover:text-[#2B2721]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirmedAction}
                className="px-5 py-2 text-xs font-bold bg-[#9E3A24] text-[#FBF7EF] rounded-[8px] hover:bg-red-800 disabled:opacity-60"
              >
                {confirmBusy ? 'Working...' : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
