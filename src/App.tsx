import { createContext, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api, type Site } from './api';
import { LangToggle, useI18n } from './i18n';
import Home from './pages/Home';
import Product from './pages/Product';
import Checkout from './pages/Checkout';
import PaymentResult from './pages/PaymentResult';
import Track from './pages/Track';
import Admin from './admin/Admin';
import { WordmarkFooter } from './components/ui/wordmark-footer';
import Page from './pages/Page';

const SiteCtx = createContext<Site | null>(null);
export const useSite = () => useContext(SiteCtx);
export const waLink = (site: Site | null) => `https://wa.me/${site?.settings['site.whatsapp'] ?? ''}`;

const navCls = ({ isActive }: { isActive: boolean }) =>
  `py-5 border-b-2 whitespace-nowrap ${isActive ? 'border-brand text-brand' : 'border-transparent hover:text-brand'}`;

function Header() {
  const { t } = useI18n();
  return (
    <header className="bg-white border-b border-line px-4 md:px-8">
      <div className="max-w-6xl mx-auto h-16 flex items-center justify-between gap-3 md:gap-6">
        <Link to="/" className="flex items-center gap-2.5 font-display font-bold text-[22px]">
          <img src="/logo.png" alt="" className="w-10 h-10 object-contain" /><span className="max-sm:hidden">Productly</span>
        </Link>
        <div className="flex items-center gap-3 md:gap-6">
          <nav className="flex gap-4 md:gap-7 font-medium">
            <NavLink to="/" end className={navCls}>{t('nav.home')}</NavLink>
            <NavLink to="/track" className={navCls}>{t('nav.track')}</NavLink>
          </nav>
          <LangToggle />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const site = useSite();
  const { t, pick } = useI18n();
  const wa = site?.settings['site.whatsapp'] as string | undefined;
  const [pages, setPages] = useState<{ slug: string; title: string; title_en: string | null }[]>([]);
  useEffect(() => { api<{ pages: { slug: string; title: string; title_en: string | null }[] }>('/api/pages').then((r) => setPages(r.pages)).catch(() => {}); }, []);
  const columns = [
    { title: t('footer.shop'), links: [{ label: t('footer.allProducts'), href: '/' }, { label: t('nav.track'), href: '/track' }] },
    ...(wa ? [{ title: t('footer.support'), links: [{ label: `WhatsApp: 0${wa.slice(3)}`, href: waLink(site) }] }] : []),
    ...(pages.length ? [{ title: t('footer.policies'), links: pages.map((p) => ({ label: pick(p.title, p.title_en), href: `/page/${p.slug}` })) }] : []),
  ];
  return (
    <WordmarkFooter
      className="mt-auto border-t border-line"
      name={(site?.settings['site.name'] as string | undefined) ?? 'Productly'}
      logo="/logo.png"
      year={new Date().getFullYear()}
      description={t('footer.description')}
      navLabel={t('footer.nav')}
      columns={columns}
    />
  );
}

function NotFound() {
  const { t } = useI18n();
  return <main className="p-10 text-center text-lg">{t('common.notFound')} <Link className="text-brand font-semibold" to="/">{t('common.backHome')}</Link></main>;
}

export default function App() {
  const [site, setSite] = useState<Site | null>(null);
  useEffect(() => { api<Site>('/api/site').then(setSite).catch(() => {}); }, []);
  const { pathname } = useLocation();
  if (pathname.startsWith('/admin')) return <Routes><Route path="/admin/*" element={<Admin />} /></Routes>;
  return (
    <SiteCtx.Provider value={site}>
      <div className="min-h-screen flex flex-col">
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/p/:slug" element={<Product />} />
          <Route path="/checkout/:slug/:planId" element={<Checkout />} />
          <Route path="/payment/success" element={<PaymentResult />} />
          <Route path="/payment/cancel" element={<PaymentResult cancelled />} />
          <Route path="/track" element={<Track />} />
          <Route path="/page/:slug" element={<Page />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <Footer />
      </div>
    </SiteCtx.Provider>
  );
}
