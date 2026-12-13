// Build-time only. Do not import into a client-side script.
const API = 'https://api.notion.com/v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm = id => id.replace(/-/g, '').toLowerCase();
const fail = message => { throw new Error('JOHOKU Notion: ' + message); };
const prop = (page, key, type) => {
  const p = page.properties?.[key];
  if (p?.type !== type) fail('missing or invalid property: ' + key);
  return p[type];
};
const txt = (p, key, type = 'rich_text') => prop(p, key, type).map(v => v.plain_text ?? '').join('');
const selected = (p, key) => prop(p, key, 'select')?.name ?? '';
const approved = p => !p.archived && !p.in_trash && prop(p, '公開承認', 'checkbox') === true;
async function query(id, token, fetcher) {
  if (!uuid.test(id)) fail('invalid data source ID');
  const result = [], seen = new Set();
  let cursor;
  do {
    const res = await fetcher(API + '/data_sources/' + id + '/query', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2026-03-11', 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_size: 100, filter: { property: '公開承認', checkbox: { equals: true } }, ...(cursor ? { start_cursor: cursor } : {}) }),
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) fail('query failed with HTTP ' + res.status);
    const body = await res.json();
    if (!Array.isArray(body.results) || typeof body.has_more !== 'boolean') fail('invalid response');
    for (const page of body.results) {
      if (page.object !== 'page' || !uuid.test(page.id)) fail('unexpected result');
      if (seen.has(norm(page.id))) fail('duplicate page');
      seen.add(norm(page.id));
      if (approved(page)) result.push(page);
    }
    cursor = body.has_more ? body.next_cursor : undefined;
    if (body.has_more && (!cursor || seen.has('cursor:' + cursor))) fail('invalid pagination cursor');
    if (cursor) seen.add('cursor:' + cursor);
  } while (cursor);
  return result;
}
export async function loadAcademics({ token, facultySource, courseSource, fetcher = fetch }) {
  if (!token || !facultySource || !courseSource) fail('missing server configuration');
  const [facultyPages, coursePages] = await Promise.all([query(facultySource, token, fetcher), query(courseSource, token, fetcher)]);
  const slugs = new Set(), codes = new Set();
  const faculties = facultyPages.map(p => {
    const name = txt(p,'名称','title'), slug = txt(p,'スラッグ'), color = txt(p,'テーマカラー');
    const kind = selected(p,'区分'), order = prop(p,'表示順','number');
    const description = txt(p,'学部紹介'), goal = txt(p,'教育目標'), department = p.properties?.['学科・専攻'] ? txt(p,'学科・専攻') : '';
    if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slugs.has(slug) || !/^#[0-9a-f]{6}$/i.test(color) || !['学部','学科','大学院'].includes(kind) || !Number.isFinite(order) || !description || !goal) fail('invalid approved faculty');
    slugs.add(slug);
    return { id: norm(p.id), name, slug, color, kind, order, department, description, goal };
  }).sort((a,b) => a.order - b.order || a.slug.localeCompare(b.slug));
  if (!faculties.some(f => f.kind === '学部')) fail('no approved faculty; refuse empty cutover');
  const facultyById = new Map(faculties.map(f => [f.id,f]));
  const courses = coursePages.map(p => {
    const name = txt(p,'科目名','title'), code = txt(p,'科目コード'), description = txt(p,'授業概要'), goal = txt(p,'到達目標');
    const kind = selected(p,'区分');
    const ids = prop(p,'所属学部','relation').map(x => norm(x.id));
    if (!name || !code || codes.has(code) || !description || !goal || !['共通基礎','専門','統合演習'].includes(kind)) fail('invalid approved course');
    if (p.properties['所属学部'].has_more || ids.some(id => !facultyById.has(id)) || (!ids.length && kind !== '共通基礎')) fail('course references unavailable faculty');
    codes.add(code);
    return { name, code, description, goal, kind, faculties: ids.map(id => facultyById.get(id).name) };
  }).sort((a,b) => a.code.localeCompare(b.code));
  if (!courses.length) fail('no approved courses; refuse empty cutover');
  return { faculties, courses };
}

const SNAPSHOT = {"faculties":[{"name":"法学部","slug":"law","color":"#233f70","kind":"学部","order":1,"department":"","description":"法規範、権利、責任、統治の仕組みを研究する。","goal":"法的判断と制度設計の基礎を身につける。"},{"name":"医学部","slug":"medicine","color":"#376f68","kind":"学部","order":2,"department":"","description":"医学・生命科学・医療制度を研究する構想。","goal":"医学と社会の関係、研究倫理を理解する。"},{"name":"工学部","slug":"engineering","color":"#465e82","kind":"学部","order":3,"department":"","description":"工学の原理と技術の社会実装を研究する。","goal":"技術的課題を分析し設計・検証する。"},{"name":"理工学部","slug":"science-engineering","color":"#416e91","kind":"学部","order":4,"department":"","description":"自然科学と工学を横断する研究構想。","goal":"数理モデルと実験に基づいて現象を検証する。"},{"name":"文学部","slug":"letters","color":"#895e61","kind":"学部","order":5,"department":"","description":"文学・歴史・思想・文化を研究する。","goal":"文化的資料を批判的に解釈する。"},{"name":"経済学部","slug":"economics","color":"#8a7344","kind":"学部","order":6,"department":"経済学科","description":"資源配分、経済制度、金融・財政を研究する。","goal":"経済理論と実証分析を通じて制度を評価する。"},{"name":"法科学科","slug":"forensic-science","color":"#576477","kind":"学科","order":7,"department":"","description":"法科学と証拠評価を研究する構想。所属学部は未確定。","goal":"科学的証拠の評価と法的手続を理解する。"},{"name":"生物圏科学研究科","slug":"biosphere-science","color":"#477448","kind":"大学院","order":8,"department":"","description":"生物圏と環境の相互作用を研究する構想。","goal":"生態系の観測・モデル化・検証を学ぶ。"},{"name":"理学研究科","slug":"science","color":"#655589","kind":"大学院","order":9,"department":"非粒子物理学専攻","description":"自然科学の研究構想。非粒子物理学専攻は作品由来の設定。","goal":"科学的な仮説と検証可能性を区別する。"}],"courses":[{"name":"法学基礎","code":"CORE-01","description":"法源、法解釈、権利義務、権限と責任の基礎を学ぶ。","goal":"権利・義務・法源・権限・責任の構造を説明する","kind":"共通基礎","faculties":[]},{"name":"経済学基礎","code":"CORE-02","description":"ミクロ・マクロ経済学の基本モデル、市場と政策を学ぶ。","goal":"市場・資源配分・外部性・政策を理解する","kind":"共通基礎","faculties":[]},{"name":"経営学基礎","code":"CORE-03","description":"組織論・会計・企業戦略・経営意思決定の基礎を学ぶ。","goal":"企業・組織・財務・意思決定を理解する","kind":"共通基礎","faculties":[]},{"name":"社会科学研究法","code":"CORE-04","description":"社会調査、研究設計、因果推論、研究倫理を学ぶ。","goal":"因果推論・調査・実証研究の限界を説明する","kind":"共通基礎","faculties":[]},{"name":"統計学・数理モデル","code":"CORE-05","description":"確率・統計的推論・数理モデルの基礎を学ぶ。","goal":"不確実性の定量化とモデル評価を行う","kind":"共通基礎","faculties":[]},{"name":"情報科学・AI基礎","code":"CORE-06","description":"プログラミング、データベース、AIの原理と安全性を学ぶ。","goal":"計算・データ・モデル・AIの限界と安全性を理解する","kind":"共通基礎","faculties":[]},{"name":"倫理学・認知と意思決定","code":"CORE-07","description":"規範倫理、認知バイアス、意思決定の基礎を学ぶ。","goal":"規範・認知バイアス・正当化を区別する","kind":"共通基礎","faculties":[]}],"snapshotDate":"2026-12-13"};

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const style=':root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#f8f9fb;color:#182336;font-family:system-ui,-apple-system,"Noto Sans JP",sans-serif;line-height:1.8}header{border-bottom:1px solid #dce1e9;background:#fff}nav{max-width:1080px;margin:auto;padding:18px 20px;display:flex;flex-wrap:wrap;gap:20px;align-items:center}nav a{font-weight:600;color:#1e3a8a;text-decoration:none}.brand{font-family:Georgia,serif;font-size:22px;margin-right:auto}main{max-width:1080px;padding:48px 20px 64px;margin:auto}h1{font-family:Georgia,"Noto Serif JP",serif;font-size:clamp(26px,5vw,40px);line-height:1.3;margin:0 0 14px}h2{font-size:20px;margin:4px 0 12px;line-height:1.45}h3{font-size:15px;margin:10px 0 4px}p{margin:0 0 12px}.sub{color:#536174;font-size:14px}.notice{border-left:3px solid #56719d;background:#eef2f8;padding:12px 16px;font-size:13px;margin:24px 0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.faculty,.course{background:white;border:1px solid #dfe4eb;border-radius:8px;padding:22px;min-width:0;overflow-wrap:anywhere}.faculty{border-top:4px solid var(--accent)}.course{margin:12px 0}.course h2{font-size:18px}.goal{font-size:14px;color:#485468}.cta{display:inline-block;color:#1e3a8a;font-weight:bold;margin-top:18px}footer{border-top:1px solid #dce1e9;color:#5d697a;padding:22px 20px;text-align:center;font-size:12px;background:#fff}.group{margin-top:32px}.group>h2{border-bottom:1px solid #dce1e9;padding-bottom:10px}@media(max-width:640px){.grid{grid-template-columns:1fr}main{padding-top:30px}nav{gap:12px}.brand{width:100%;margin:0}.faculty,.course{padding:17px}}';
function render(data,syllabus,mode){
 const info=mode==='live'?'Notion API連携':'Notion承認済みデータのスナップショット（'+esc(data.snapshotDate)+'）';
 const notice='<div class="notice">独立した教育・研究構想の公開資料です。認可大学、学位・単位授与、学生募集、実際の開講を示すものではありません。</div>';
 const facCard=f=>'<article class="faculty" id="'+esc(f.slug)+'" style="--accent:'+esc(f.color)+'"><p class="sub">'+esc(f.kind)+'</p><h2>'+esc(f.name)+'</h2>'+(f.department?'<p class="sub">'+esc(f.department)+'</p>':'')+'<p>'+esc(f.description)+'</p><h3>教育目標</h3><p class="goal">'+esc(f.goal)+'</p><a class="cta" href="/academics/syllabus/#'+esc(f.slug)+'">科目構想を見る →</a></article>';
 const courseCard=c=>'<article class="course"><p class="sub">'+esc(c.code)+' ／ '+esc(c.kind)+'</p><h2>'+esc(c.name)+'</h2><p>'+esc(c.description)+'</p><p class="goal">到達目標：'+esc(c.goal)+'</p></article>';
 const section=(name,slug,cs)=>'<section class="group" id="'+esc(slug)+'"><h2>'+esc(name)+'</h2>'+(cs.length?cs.map(courseCard).join(''):'<p class="sub">専門科目は準備中です。</p>')+'</section>';
 const common=data.courses.filter(c=>!c.faculties.length), shared=data.courses.filter(c=>c.faculties.length>1);
 const body=syllabus?'<p class="sub">全'+data.courses.length+'科目の授業計画案</p>'+notice+section('全学共通','common',common)+data.faculties.map(f=>section(f.name,f.slug,data.courses.filter(c=>c.faculties.length===1&&c.faculties.includes(f.name)))).join('')+(shared.length?section('学部横断演習','cross',shared):'')+'<a class="cta" href="/academics/">学部構想へ戻る</a>':'<p class="sub">社会科学と情報科学の融合 — 社会制度の理解・設計・実装・検証</p>'+notice+'<div class="grid">'+data.faculties.map(facCard).join('')+'</div><a class="cta" href="/academics/syllabus/">全科目構想を見る →</a>';
 const title=syllabus?'科目構想':'学部構想';
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | JOHOKU 城北大学構想</title><style>'+style+'</style></head><body><header><nav><a class="brand" href="/">JOHOKU 城北大学構想</a><a href="/">ホーム</a><a href="/academics/">学部構想</a><a href="/academics/syllabus/">科目構想</a><a href="/library/">図書館</a></nav></header><main><h1>'+title+'</h1>'+body+'</main><footer>'+info+' ｜ JOHOKU 教育・研究プロジェクト</footer></body></html>';
}
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(!['/academics','/academics/','/academics/syllabus','/academics/syllabus/'].includes(path)||!['GET','HEAD'].includes(request.method))return fetch(request);
 let data=SNAPSHOT,mode='snapshot';
 if(env.JOHOKU_ACADEMICS_SOURCE==='notion'){
   try{data=await loadAcademics({token:env.NOTION_API_KEY,facultySource:env.NOTION_FACULTY_SOURCE_ID,courseSource:env.NOTION_COURSE_SOURCE_ID});mode='live'}catch{return new Response('教育・研究カタログを取得できませんでした。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})}
 }
 return new Response(request.method==='HEAD'?null:render(data,path.includes('syllabus'),mode),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Johoku-Source':mode,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}};