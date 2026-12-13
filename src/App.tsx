import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { StoreSettings } from './types/store.ts';
import { Layout } from './components/Layout.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { ProductPage } from './pages/ProductPage.tsx';
import {
  AboutPage,
  AffiliateDisclosurePage,
  ContactPage,
  NotFoundPage,
  PrivacyPolicyPage,
  TermsPage,
} from './pages/EditorialPages.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF7EF] text-[#2B2721] flex items-center justify-center p-6 text-center">
          <div className="max-w-md bg-white border border-[#AE8220]/25 rounded-[24px] p-8 space-y-4 shadow-sm">
            <h1 className="text-3xl font-bold text-[#AE8220]">Something Went Wrong</h1>
            <p className="text-sm text-[#2B2721]">
              We encountered an unexpected rendering error. Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  const loadBootstrap = useCallback(() => {
    fetch('/api/storefront/bootstrap')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { settings: StoreSettings | null } | null) => {
        if (!data) return;
        setSettings(data.settings);
      })
      .catch(() => {
        // Storefront continues cleanly if bootstrap retries
      });
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ScrollToTop />
        <Layout settings={settings}>
          <Routes>
            <Route path="/" element={<HomePage settings={settings} />} />
            <Route path="/catalog" element={<CatalogPage settings={settings} />} />
            <Route path="/search" element={<CatalogPage settings={settings} />} />
            <Route path="/product/:slug" element={<ProductPage settings={settings} />} />
            <Route path="/about" element={<AboutPage settings={settings} />} />
            <Route path="/contact" element={<ContactPage settings={settings} />} />
            <Route
              path="/affiliate-disclosure"
              element={<AffiliateDisclosurePage settings={settings} />}
            />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage settings={settings} />} />
            <Route path="/terms" element={<TermsPage settings={settings} />} />
            <Route path="/admin" element={<AdminPage onStorefrontUpdated={loadBootstrap} />} />
            <Route path="*" element={<NotFoundPage settings={settings} />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
