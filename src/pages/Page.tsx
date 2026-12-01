import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useI18n } from '../i18n';

interface PageData { title: string; title_en: string | null; body: string; body_en: string }

// লেখা সাধারণ টেক্সট হিসেবে দেখানো হয় (HTML নয়): ফাঁকা লাইনে অনুচ্ছেদ, "# " দিয়ে শিরোনাম।
export default function Page() {
  const { slug } = useParams();
  const { t, pick } = useI18n();
  const [page, setPage] = useState<PageData | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setPage(null); setMissing(false);
    api<{ page: PageData }>(`/api/pages/${slug}`).then((r) => setPage(r.page)).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <main className="p-10 text-center text-lg">{t('common.notFound')} <Link className="text-brand font-semibold" to="/">{t('common.backHome')}</Link></main>;
  if (!page) return <main className="p-10 text-center text-muted">{t('common.loading')}</main>;
  return (
    <main className="px-4 py-10">
      <article className="max-w-3xl mx-auto bg-white border border-line rounded-[18px] p-7 md:p-10 flex flex-col gap-4">
        <h1 className="font-display font-bold text-3xl m-0">{pick(page.title, page.title_en)}</h1>
        {pick(page.body, page.body_en).split(/\n\s*\n/).map((block, i) => block.trim().startsWith('# ')
          ? <h2 key={i} className="font-display font-semibold text-xl m-0 mt-2">{block.trim().slice(2)}</h2>
          : <p key={i} className="m-0 text-[17px] leading-relaxed whitespace-pre-line">{block.trim()}</p>)}
      </article>
    </main>
  );
}
