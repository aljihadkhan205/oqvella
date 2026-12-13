import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { BookOpen, Menu, Search, X } from 'lucide-react';
import type { StoreSettings } from '../types/store.ts';

interface LayoutProps {
  settings: StoreSettings | null;
  children: ReactNode;
}

export function Layout({ settings, children }: LayoutProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const siteName = (settings?.siteName || 'OQVELLA').toUpperCase();
  const announcement =
    settings?.announcementText ||
    'CURATED OBJECTS FOR QUIET STUDY & THOUGHTFUL LIVING — EXPLORE THE ARCHIVE';

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(q ? `/catalog?q=${encodeURIComponent(q)}` : '/catalog');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 ${
      isActive
        ? 'text-[#AE8220] font-bold underline underline-offset-4 decoration-[#AE8220]'
        : 'text-[#2B2721] hover:text-[#AE8220]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF7EF] text-[#2B2721]">
      {/* Gold Announcement Bar with scrolling text */}
      {settings?.announcementEnabled !== false && announcement && (
        <div className="bg-[#AE8220] text-[#FBF7EF] py-2 overflow-hidden border-b border-[#966E18]">
          <div className="animate-marquee text-xs sm:text-sm tracking-[0.14em] uppercase">
            <span className="mx-10">{announcement}</span>
            <span aria-hidden="true" className="mx-10">
              {announcement}
            </span>
            <span aria-hidden="true" className="mx-10">
              {announcement}
            </span>
            <span aria-hidden="true" className="mx-10">
              {announcement}
            </span>
          </div>
        </div>
      )}

      {/* Header: Left menu (Home, Catalog, Contact), Centered logo (gold open-book above OQVELLA), Right search icon */}
      <header className="bg-[#FBF7EF] border-b border-[#AE8220]/20">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4 grid grid-cols-3 items-center gap-4">
          {/* Left Zone */}
          <div className="flex items-center">
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/catalog" className={navLinkClass}>
                Catalog
              </NavLink>
              <NavLink to="/contact" className={navLinkClass}>
                Contact
              </NavLink>
            </nav>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#2B2721] hover:text-[#AE8220] rounded-[8px] border border-[#AE8220]/25"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Center Zone: Gold Open-Book Icon above OQVELLA */}
          <div className="flex justify-center">
            <Link
              to="/"
              className="inline-flex flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AE8220] rounded-[8px] px-2 py-1"
            >
              {settings?.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={siteName}
                  referrerPolicy="no-referrer"
                  className="h-7 w-auto object-contain"
                />
              ) : (
                <BookOpen className="w-6 h-6 text-[#AE8220]" strokeWidth={1.8} />
              )}
              <span className="text-xl sm:text-2xl font-bold tracking-[0.22em] uppercase text-[#2B2721] whitespace-nowrap">
                {siteName}
              </span>
            </Link>
          </div>

          {/* Right Zone: Search Icon only */}
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Toggle search"
              className="inline-flex items-center justify-center w-10 h-10 text-[#2B2721] hover:text-[#AE8220] rounded-[8px] border border-[#AE8220]/25 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-[#AE8220]/20 bg-[#F4EDE0]">
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-3xl mx-auto px-5 sm:px-8 py-3 flex items-center gap-3"
            >
              <Search className="w-4 h-4 text-[#AE8220] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search brass pens, lamps, leather folios..."
                className="w-full bg-transparent text-sm text-[#2B2721] placeholder:text-[#5C5549] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold bg-[#AE8220] text-[#FBF7EF] rounded-[8px] hover:bg-[#966E18] transition-colors whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#AE8220]/20 bg-[#FBF7EF] px-5 py-4 flex flex-col gap-3">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              Home
            </NavLink>
            <NavLink
              to="/catalog"
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              Catalog
            </NavLink>
            <NavLink
              to="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              Contact
            </NavLink>
            <NavLink
              to="/about"
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              About
            </NavLink>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Simple Footer on Gold #AE8220 (no payment icons) */}
      <footer className="bg-[#AE8220] text-[#FBF7EF]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row items-center justify-between gap-6 border-b border-[#FBF7EF]/20">
          <Link to="/" className="inline-flex items-center gap-2.5 text-xl font-bold tracking-[0.2em] uppercase">
            <BookOpen className="w-5 h-5" strokeWidth={1.8} />
            <span>{siteName}</span>
          </Link>

          <nav className="flex flex-wrap items-center justify-center gap-6 text-sm">
            <Link to="/" className="hover:underline underline-offset-4">
              Home
            </Link>
            <Link to="/catalog" className="hover:underline underline-offset-4">
              Catalog
            </Link>
            <Link to="/about" className="hover:underline underline-offset-4">
              About
            </Link>
            <Link to="/contact" className="hover:underline underline-offset-4">
              Contact
            </Link>
            <Link to="/affiliate-disclosure" className="hover:underline underline-offset-4">
              Affiliate Disclosure
            </Link>
            <Link to="/privacy-policy" className="hover:underline underline-offset-4">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:underline underline-offset-4">
              Terms
            </Link>
          </nav>
        </div>

        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#FBF7EF]/90">
          <p>
            © {new Date().getFullYear()} {siteName}. Curated affiliate objects fulfilled on
            AliExpress.
          </p>
          <div className="flex items-center gap-5">
            {settings?.socialLinks?.instagram && (
              <a
                href={settings.socialLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Instagram
              </a>
            )}
            {settings?.socialLinks?.pinterest && (
              <a
                href={settings.socialLinks.pinterest}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                Pinterest
              </a>
            )}
            <Link to="/admin" className="hover:underline">
              Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
