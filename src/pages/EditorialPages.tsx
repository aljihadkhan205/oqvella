import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { StoreSettings } from '../types/store.ts';
import { SeoHead } from '../components/SeoHead.tsx';

const FORMSPREE_URL = 'https://formspree.io/f/mvkrarky';

interface EditorialPageProps {
  settings: StoreSettings | null;
}

function LegalPage({
  siteName,
  title,
  description,
  sections,
}: {
  siteName: string;
  title: string;
  description: string;
  sections: Array<[string, string]>;
}) {
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-8 py-16 space-y-8 text-base text-[#2B2721] leading-relaxed">
      <SeoHead title={`${title} — ${siteName}`} description={description} />
      <header className="space-y-3 border-b border-[#AE8220]/20 pb-8">
        <h1 className="text-4xl sm:text-5xl font-bold text-[#AE8220]">{title}</h1>
        <p className="text-sm text-[#5C5549]">Last updated: December 2026</p>
      </header>
      {sections.map(([heading, body]) => (
        <section key={heading} className="space-y-2">
          <h2 className="text-2xl font-bold text-[#AE8220]">{heading}</h2>
          <p>{body}</p>
        </section>
      ))}
    </article>
  );
}

export function AboutPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <LegalPage
      siteName={siteName}
      title="About Us"
      description={`What ${siteName} is and how it works.`}
      sections={[
        ["Who we are", `${siteName} is a small online collection of objects for reading, writing and quiet study: desk pieces, lamps, journals and other things that make a corner feel like your own.`],
        ["How it works", `We are not a shop. We do not hold stock, take payments or ship orders. Each product page tells you about an item, and the Buy Now button takes you to its listing on AliExpress, where you choose options and complete your purchase with the seller.`],
        ["How we are funded", `Our product links are affiliate links. If you buy after clicking one, we may earn a commission at no extra cost to you.`],
        ["Before you buy", `Prices, stock and shipping are set by AliExpress sellers and can change at any time. Please check the final details on AliExpress before ordering.`],
      ]}
    />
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
    const payload = JSON.stringify({ name, email, message });
    const send = (url: string) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: payload,
      })
        .then((r) => r.ok)
        .catch(() => false);
    // Formspree emails the owner; our own API keeps a copy for the admin Messages tab.
    const [emailed, saved] = await Promise.all([send(FORMSPREE_URL), send('/api/contact')]);
    if (emailed || saved) {
      setStatus({ ok: true, text: 'Thank you. Your message has been received.' });
      setName('');
      setEmail('');
      setMessage('');
    } else {
      setStatus({ ok: false, text: 'Unable to send your message. Please try again later.' });
    }
    setSubmitting(false);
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
          Questions about a listing or a broken link? Write to us below. For orders, delivery or
          refunds, please contact the seller on AliExpress.
        </p>
        {settings?.socialLinks?.email && (
          <p className="text-base">
            Email:{' '}
            <a className="underline text-[#AE8220]" href={`mailto:${settings.socialLinks.email}`}>
              {settings.socialLinks.email}
            </a>
          </p>
        )}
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
    <LegalPage
      siteName={siteName}
      title="Affiliate Disclosure"
      description={`How ${siteName} earns money from affiliate links.`}
      sections={[
        ["Affiliate links", `${siteName} takes part in the AliExpress Affiliate Program. Product links on this site, including the Buy Now buttons, are affiliate links.`],
        ["What this means for you", `If you click a link and make a qualifying purchase, we may receive a commission. You pay no extra because of it.`],
        ["Our role", `We are an independent website, not AliExpress and not the seller. The seller is responsible for the product, delivery, returns and refunds.`],
        ["Prices and details", `Information shown here may be out of date. The price and terms on AliExpress at the time of your order are the ones that apply.`],
      ]}
    />
  );
}

export function PrivacyPolicyPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <LegalPage
      siteName={siteName}
      title="Privacy Policy"
      description={`What information ${siteName} collects and why.`}
      sections={[
        ["What we collect", `If you send a contact message, we store your name, email address and message. If you join the newsletter, we store your email address. When you click Buy Now, we record the product, the time, the page you came from and your device type (mobile, tablet or desktop).`],
        ["Security data", `To limit spam and repeated login attempts, we keep a scrambled (hashed) form of the visitor IP address for about a day.`],
        ["Cookies", `Visitors get no tracking cookies from us. A single login cookie is used only by the site administrator.`],
        ["Other services", `Contact form messages are also delivered to us by email through Formspree. Our hosting and database providers process data to run the site and may keep their own technical logs. Fonts are loaded from Google Fonts, and some product images and videos load from AliExpress servers, so those companies receive your IP address. After you click through to AliExpress, its own privacy policy and cookies apply.`],
        ["How we use it", `We use this information to answer you, send the updates you asked for, count clicks and protect the site. We do not sell it.`],
        ["Your choices", `You can ask us to show, correct or delete your information, or to stop emails, using the Contact page.`],
      ]}
    />
  );
}

export function TermsPage({ settings }: EditorialPageProps) {
  const siteName = settings?.siteName || 'OQVELLA';
  return (
    <LegalPage
      siteName={siteName}
      title="Terms of Use"
      description={`Terms for using ${siteName}.`}
      sections={[
        ["Using this site", `By using ${siteName} you agree to these terms. Please do not misuse the site, try to access restricted areas or disrupt its operation.`],
        ["No sales by us", `We do not sell products. Any purchase is a contract between you and the seller on AliExpress, under the terms of AliExpress and that seller. Orders, shipping, warranties, returns and refunds are handled there.`],
        ["Accuracy", `We try to keep information correct but do not guarantee that prices, descriptions, images or availability are complete or current.`],
        ["External links", `We are not responsible for the content or practices of other websites.`],
        ["Liability", `To the extent allowed by law, we are not liable for loss arising from your use of this site or from products bought through its links.`],
        ["Content and changes", `Product names, images and trademarks belong to their owners. We may update these terms; the date above shows the latest version.`],
      ]}
    />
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
