// Branding overlay: same-origin upstream, no API/body/auth changes; successful HTML only.
const BRAND='JOHOKU 城北大学構想', EN='JOHOKU Education & Research Project';
const publicPath=p=>p==='/'||/^\/(?:articles|news|topics)(?:\/|$)/.test(p)||/^\/(?:about(?:\/recruitment)?|admissions(?:\/survey)?|library|research|career)\/?$/.test(p)||/^\/students(?:\/(?:account|register|board(?:\/thread)?|books|lectures|creator|library))?\/?$/.test(p)||/^\/admin\/(?:library|students|survey-results)\/?$/.test(p);
const rename=s=>s.replaceAll('Johoku University of Information Studies',EN).replaceAll('城北情報大学',BRAND).replaceAll('JUIS DIGITAL LIBRARY','JOHOKU DIGITAL LIBRARY').replaceAll('JUIS / LIBRARY ADMINISTRATION','JOHOKU / LIBRARY ADMINISTRATION');
const notice='<div style="background:#eef2f8;color:#263b5e;padding:12px 20px;font-size:13px;text-align:center">JOHOKUは独立した教育・研究構想です。認可大学・学位授与・学生募集を示すものではありません。</div>';
export default {async fetch(request){
 const u=new URL(request.url);
 if(u.hostname==='johoku.acta.jp'&&['GET','HEAD'].includes(request.method)&&['/llms.txt','/robots.txt'].includes(u.pathname)){
   const robots='User-agent: *\nDisallow: /admin/\nDisallow: /students/\nDisallow: /api/\nDisallow: /admissions/survey/\nSitemap: https://johoku.acta.jp/sitemap-index.xml\n';
   const llms='# JOHOKU 城北大学構想\n\n> 独立した教育・研究構想。認可大学・学位授与・学生募集・実際の開講を示すものではありません。\n\n## 公開資料\n- [ホーム](https://johoku.acta.jp/)\n- [学部構想](https://johoku.acta.jp/academics/)\n- [科目構想](https://johoku.acta.jp/academics/syllabus/)\n- [記事・コラム](https://johoku.acta.jp/articles/)\n- [電子図書館](https://johoku.acta.jp/library/)\n';
   return new Response(request.method==='HEAD'?null:u.pathname==='/robots.txt'?robots:llms,{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store','x-johoku-brand':'2026-12-13'}});
 }
 const response=await fetch(request);
 if(u.hostname==='johoku.acta.jp'&&request.method==='GET'&&response.status===200&&/^\/sitemap(?:-index|-\d+)?\.xml$/.test(u.pathname)){
   const h=new Headers(response.headers);for(const k of ['content-length','content-encoding','etag','last-modified'])h.delete(k);h.set('cache-control','no-store');return new Response((await response.text()).replaceAll('https://juis-ac.jp','https://johoku.acta.jp'),{headers:h});
 }
 if(u.hostname!=='johoku.acta.jp'||!publicPath(u.pathname)||request.method!=='GET'||response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return response;
 const h=new Headers(response.headers);
 for(const key of ['content-length','content-encoding','etag','last-modified'])h.delete(key);
 h.set('Cache-Control','no-store');h.set('X-Johoku-Brand','2026-12-13');
 const rewriter=new HTMLRewriter()
 .on('title',{text(t){t.replace(rename(t.text))}})
 .on('main h1,main h2,main h3,main .library-eyebrow,main p',{text(t){if(/城北情報大学|Johoku University of Information Studies|JUIS DIGITAL LIBRARY|JUIS \/ LIBRARY ADMINISTRATION/.test(t.text))t.replace(rename(t.text));}})
 .on('meta[name="description"],meta[property="og:site_name"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]',{element(e){const v=e.getAttribute('content');if(v)e.setAttribute('content',rename(v).replaceAll('公式サイト','教育・研究構想'));}})
 .on('link[rel="canonical"],meta[property="og:url"]',{element(e){const k=e.tagName==='link'?'href':'content',v=e.getAttribute(k);if(v){try{const a=new URL(v);if(a.hostname==='juis-ac.jp'){a.hostname='johoku.acta.jp';e.setAttribute(k,a.toString());}}catch{}}}})
 .on('header a[href="/"] h1, footer h2',{element(e){e.setInnerContent(BRAND)}})
 .on('header a[href="/"] p, footer p.text-xs.mb-4',{element(e){e.setInnerContent(EN)}})
 .on('header img,footer img',{element(e){const a=e.getAttribute('alt');if(a)e.setAttribute('alt',rename(a))}})
 .on('footer p.text-xs.mb-2',{element(e){e.remove()}})
 .on('footer p',{text(t){t.replace(rename(t.text))}})
 .on('header a[href="/admissions/"],footer a[href="/admissions/"],footer a[href="/about/recruitment/"]',{element(e){e.remove()}})
 .on('header a[href="/academics/"],footer a[href="/academics/"]',{element(e){e.setInnerContent('学部構想')}})
 .on('header a[href="/about/"],footer a[href="/about/"]',{element(e){e.setInnerContent('プロジェクト紹介')}})
 .on('script[type="application/ld+json"]',{element(e){e.remove()}})
 .on('main',{element(e){e.prepend(notice,{html:true})}});
 if(u.pathname==='/')rewriter.on('main section > div:first-child h2',{element(e){e.setInnerContent('AIが働く社会を、設計する。')}}).on('main section > div:first-child .w-24',{element(e){e.after('<p style="color:white;font-size:16px;margin:0 0 24px">社会科学と情報科学の融合 — 法学を基礎とした制度設計</p><p style="margin:0 0 24px"><a href="/academics/" style="display:inline-block;background:white;color:#1e3a8a;padding:12px 20px;border-radius:6px;font-weight:bold">6学部の構想を見る</a> <a href="/academics/syllabus/" style="display:inline-block;background:white;color:#1e3a8a;padding:12px 20px;border-radius:6px;font-weight:bold">科目構想を見る</a></p>',{html:true})}});
 return rewriter.transform(new Response(response.body,{status:response.status,headers:h}));
}};
