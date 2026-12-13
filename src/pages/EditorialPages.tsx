import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { StoreSettings } from '../types/store.ts';
import { SeoHead } from '../components/SeoHead.tsx';

interface EditorialPageProps {
  settings: StoreSettings | null;
}

export function AboutPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-8 py-16 space-y-8">
      <SeoHead
        title={`About — ${siteName}`}
        description={`Learn about the curatorial philosophy behind ${siteName}.`}
      />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl sm:text-5xl font-bold text-[#AE8220]">About {siteName}</h1>
      </header>
      <div className="space-y-5 text-base text-[#2B2721] leading-relaxed">
        <p>
          {siteName} is an independent curatorial archive dedicated to objects that elevate daily
          reading, writing, and quiet study. Rather than overwhelming visitors with endless catalog
          feeds, each fountain pen, study lamp, leather folio, and desk timepiece is individually
          selected for material character and timeless proportion.
        </p>
        <p>
          {siteName} operates strictly as an editorial affiliate publication. We do not process
          checkout, hold inventory, or store customer payment details. When you select{' '}
          <strong>Buy Now</strong> on any object, you are directed straight to the merchant listing
          on AliExpress to inspect live shipping, options, and complete your purchase.
        </p>
      </div>
    </article>
  );
}

export function ContactPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const r = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });
      const data = (await r.json()) as { message?: string; error?: string };
      if (!r.ok) {
        setStatus({ ok: false, text: data.error || 'Unable to send message.' });
      } else {
        setStatus({ ok: true, text: data.message || 'Message sent.' });
        setName('');
        setEmail('');
        setMessage('');
      }
    } catch {
      setStatus({ ok: false, text: 'Network error. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-5 sm:px-8 py-16 space-y-8">
      <SeoHead
        title={`Contact — ${siteName}`}
        description={`Reach the ${siteName} editorial and curation desk.`}
      />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl sm:text-5xl font-bold text-[#AE8220]">Contact Us</h1>
        <p className="text-base text-[#2B2721]">
          Questions about a curated listing, broken merchant link, or editorial submission? Write to
          us below.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 bg-white border border-[#AE8220]/20 rounded-[24px] p-6 sm:p-8 shadow-sm"
      >
        <div>
          <label className="block text-sm font-bold text-[#2B2721] mb-2">Your Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 bg-[#FBF7EF] border border-[#AE8220]/30 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-[#2B2721] mb-2">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-[#FBF7EF] border border-[#AE8220]/30 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-[#2B2721] mb-2">Message</label>
          <textarea
            rows={5}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-4 py-3 bg-[#FBF7EF] border border-[#AE8220]/30 rounded-[8px] text-sm text-[#2B2721] focus:outline-none focus:border-[#AE8220]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="px-7 py-3 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] hover:bg-[#966E18] disabled:opacity-60 transition-colors"
        >
          {submitting ? 'Sending...' : 'Send Message'}
        </button>
        {status && (
          <p className={`text-sm ${status.ok ? 'text-[#AE8220] font-bold' : 'text-red-700'}`}>
            {status.text}
          </p>
        )}
      </form>
    </div>
  );
}

export function AffiliateDisclosurePage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-8 py-16 space-y-6 text-base text-[#2B2721] leading-relaxed">
      <SeoHead
        title={`Affiliate Disclosure — ${siteName}`}
        description={`Transparency disclosure for affiliate links on ${siteName}.`}
      />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl font-bold text-[#AE8220]">Affiliate Disclosure</h1>
      </header>
      <p>
        {siteName} participates in the AliExpress Affiliate Program. Many of the product links
        across this website—including every <strong>Buy Now</strong> button—are affiliate links
        routed through our outbound tracking path.
      </p>
      <p>
        If you click a link and make a purchase on AliExpress, {siteName} may earn a small referral
        commission at <strong>no extra cost to you</strong>. This commission supports the curation
        and upkeep of the archive.
      </p>
      <p>
        Product pricing, promotional discounts, shipping terms, and stock availability are set
        exclusively by AliExpress merchants and may change between our daily price updates and the
        time you complete checkout.
      </p>
    </article>
  );
}

export function PrivacyPolicyPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-8 py-16 space-y-6 text-base text-[#2B2721] leading-relaxed">
      <SeoHead
        title={`Privacy Policy — ${siteName}`}
        description={`Privacy practices for visitors to ${siteName}.`}
      />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl font-bold text-[#AE8220]">Privacy Policy</h1>
      </header>
      <p>
        {siteName} does not require customer accounts, does not collect payment details, and does
        not track personal browsing profiles across third-party sites.
      </p>
      <p>
        When you click an outbound <strong>Buy Now</strong> link, our server records only
        aggregate referral analytics: the product clicked, timestamp, referring page path, and broad
        device class (mobile, tablet, or desktop). We do not store IP addresses or personally
        identifiable cookies for affiliate click counting.
      </p>
      <p>
        If you voluntarily subscribe to our email dispatch or submit a contact message, your email
        address is used solely to deliver updates or reply to your inquiry.
      </p>
    </article>
  );
}

export function TermsPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-8 py-16 space-y-6 text-base text-[#2B2721] leading-relaxed">
      <SeoHead
        title={`Terms of Use — ${siteName}`}
        description={`Terms and conditions governing use of ${siteName}.`}
      />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl font-bold text-[#AE8220]">Terms of Use</h1>
      </header>
      <p>
        {siteName} is an informational curation and affiliate discovery site. All purchases, order
        fulfillment, warranties, returns, and customer disputes are governed solely by the
        merchant&apos;s terms on AliExpress.
      </p>
      <p>
        Displayed prices, discounts, and specifications are provided for reference and refreshed
        periodically. Always confirm final price, shipping fees, and variant availability on
        AliExpress prior to purchase.
      </p>
    </article>
  );
}

export function NotFoundPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <div className="max-w-3xl mx-auto px-5 py-28 text-center space-y-5">
      <SeoHead
        title={`Page Not Found — ${siteName}`}
        description="The requested page could not be found."
      />
      <p className="text-sm font-bold text-[#AE8220]">404</p>
      <h1 className="text-5xl font-bold text-[#AE8220]">Page Not Found</h1>
      <p className="text-base text-[#2B2721] max-w-md mx-auto">
        The page you are looking for does not exist or has been relocated.
      </p>
      <div className="pt-2">
        <Link
          to="/"
          className="inline-block px-7 py-3 bg-[#AE8220] text-[#FBF7EF] text-sm font-bold rounded-[8px] hover:bg-[#966E18] transition-colors"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}
