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
    const description = txt(p,'学部紹介'), goal = txt(p,'教育目標');
    if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slugs.has(slug) || !/^#[0-9a-f]{6}$/i.test(color) || !['学部','大学院'].includes(kind) || !Number.isFinite(order) || !description || !goal) fail('invalid approved faculty');
    slugs.add(slug);
    return { id: norm(p.id), name, slug, color, kind, order, description, goal };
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

const SNAPSHOT = {"faculties":[{"name":"情報法経学部","slug":"law-economics","color":"#1e3a8a","kind":"学部","order":1,"description":"法学・経済学・情報科学を統合し、AIが執行する社会制度の権利配分、意思決定権限、責任帰属、訂正手続を研究する。","goal":"法規範と経済モデルを形式化し、制度の合法性・効率性・検証可能性を総合評価できる。"},{"name":"社会福祉学部","slug":"social-welfare","color":"#b45253","kind":"学部","order":2,"description":"社会保障・医療・福祉の制度と対人援助を基礎に、データと技術による支援の質・アクセス・財政の改善を研究する。","goal":"利用者の権利と尊厳を保障しながら、支援制度の評価と安全な情報システム設計ができる。"},{"name":"知的財産商学部","slug":"intellectual-property-commerce","color":"#8a6d3b","kind":"学部","order":3,"description":"知的財産法・商法・経営・会計を横断し、創作物、技術、ブランド、データを持続的な事業資産として活用する仕組みを研究する。","goal":"権利処理、資産評価、事業モデル、取引リスクを統合的に設計できる。"},{"name":"コミュニケーション保障学部","slug":"communication-access","color":"#2f6f6f","kind":"学部","order":4,"description":"情報へのアクセス、表現、言語、障害、認知の多様性を扱い、誰もが情報を取得し意思を伝えられる制度と技術を研究する。","goal":"アクセシビリティ、プライバシー、情報保障を評価し、利用者参加型の改善を設計できる。"},{"name":"システム農学部","slug":"systems-agriculture","color":"#3f6b34","kind":"学部","order":5,"description":"農業・環境・地域経済を相互依存するシステムとして捉え、GIS、観測データ、資源管理、制度設計を統合する。","goal":"生産・物流・環境負荷を分析し、地域の条件に適した持続可能な農業システムを設計できる。"},{"name":"College of Design","slug":"design","color":"#6b3f8a","kind":"学部","order":6,"description":"視覚表現、サービスデザイン、文化資産、インタラクション、デジタル制作を横断し、社会課題に対する表現と体験を設計する。","goal":"調査から試作、ユーザー評価、権利処理、制作工程管理まで一貫して実践できる。"}],"courses":[{"name":"情報保障の基礎","code":"CA-101","description":"障害・言語・情報取得の障壁を学ぶ","goal":"情報保障の課題を説明する","kind":"専門","faculties":["コミュニケーション保障学部"]},{"name":"アクセシビリティ設計","code":"CA-102","description":"利用者調査とWebアクセシビリティ","goal":"利用可能性の評価と改善を行う","kind":"専門","faculties":["コミュニケーション保障学部"]},{"name":"言語・認知・コミュニケーション","code":"CA-103","description":"認知特性と意思伝達の多様性","goal":"コミュニケーション障壁を分析する","kind":"専門","faculties":["コミュニケーション保障学部"]},{"name":"情報保障とAI演習","code":"CA-104","description":"字幕・翻訳・支援AIの品質と責任","goal":"誤りの救済と検証方法を設計する","kind":"統合演習","faculties":["コミュニケーション保障学部"]},{"name":"法学基礎","code":"CORE-01","description":"法源、法解釈、権利義務、権限と責任の基礎を学ぶ。","goal":"権利・義務・法源・権限・責任の構造を説明する","kind":"共通基礎","faculties":[]},{"name":"経済学基礎","code":"CORE-02","description":"ミクロ・マクロ経済学の基本モデル、市場と政策を学ぶ。","goal":"市場・資源配分・外部性・政策を理解する","kind":"共通基礎","faculties":[]},{"name":"経営学基礎","code":"CORE-03","description":"組織論・会計・企業戦略・経営意思決定の基礎を学ぶ。","goal":"企業・組織・財務・意思決定を理解する","kind":"共通基礎","faculties":[]},{"name":"社会科学研究法","code":"CORE-04","description":"社会調査、研究設計、因果推論、研究倫理を学ぶ。","goal":"因果推論・調査・実証研究の限界を説明する","kind":"共通基礎","faculties":[]},{"name":"統計学・数理モデル","code":"CORE-05","description":"確率・統計的推論・数理モデルの基礎を学ぶ。","goal":"不確実性の定量化とモデル評価を行う","kind":"共通基礎","faculties":[]},{"name":"情報科学・AI基礎","code":"CORE-06","description":"プログラミング、データベース、AIの原理と安全性を学ぶ。","goal":"計算・データ・モデル・AIの限界と安全性を理解する","kind":"共通基礎","faculties":[]},{"name":"倫理学・認知と意思決定","code":"CORE-07","description":"規範倫理、認知バイアス、意思決定の基礎を学ぶ。","goal":"規範・認知バイアス・正当化を区別する","kind":"共通基礎","faculties":[]},{"name":"デザイン思考入門","code":"DE-101","description":"観察・課題設定・試作・評価","goal":"利用者中心の課題を定義する","kind":"専門","faculties":["College of Design"]},{"name":"視覚表現と情報デザイン","code":"DE-102","description":"情報階層・タイポグラフィ・視覚化","goal":"理解しやすい表現を設計する","kind":"専門","faculties":["College of Design"]},{"name":"デジタル制作と文化資産","code":"DE-103","description":"キャラクター・出版・映像と権利管理","goal":"制作資産を再利用可能に管理する","kind":"専門","faculties":["College of Design"]},{"name":"サービスデザイン演習","code":"DE-104","description":"利用者体験・業務フロー・試作","goal":"サービスの効果とリスクを検証する","kind":"統合演習","faculties":["College of Design"]},{"name":"法情報学・計量法学","code":"INT-01","description":"法規範の形式化、法制度の数理モデルと検証方法を学ぶ。","goal":"法規範を形式化し制度の検証可能性を評価する","kind":"専門","faculties":["情報法経学部"]},{"name":"AIガバナンス・制度設計","code":"INT-02","description":"AIの権限・監査・責任帰属・復旧を統合的に設計する。","goal":"権限・責任・監査・訂正の設計を実装し検証する","kind":"統合演習","faculties":["情報法経学部","社会福祉学部","知的財産商学部","コミュニケーション保障学部","システム農学部","College of Design"]},{"name":"ブランドと知的財産","code":"IP-101","description":"商標・著作権とブランド形成を学ぶ","goal":"権利処理とブランド戦略を説明する","kind":"専門","faculties":["知的財産商学部"]},{"name":"知的財産法とデータ取引","code":"IP-102","description":"特許・著作権・営業秘密とライセンス","goal":"取引の権利とリスクを特定する","kind":"専門","faculties":["知的財産商学部"]},{"name":"企業価値評価とM&A","code":"IP-103","description":"財務分析・企業価値・買収契約を学ぶ","goal":"評価仮定と責任配分を検証する","kind":"専門","faculties":["知的財産商学部"]},{"name":"IP事業設計演習","code":"IP-104","description":"コンテンツ・技術の事業化計画を作る","goal":"収益モデルと権利管理を統合する","kind":"統合演習","faculties":["知的財産商学部"]},{"name":"情報社会と法制度入門","code":"LE-101","description":"法制度と情報技術の相互作用を学ぶ","goal":"権利・義務・権限の構造を説明する","kind":"専門","faculties":["情報法経学部"]},{"name":"計量法学・制度の形式化","code":"LE-102","description":"法規範を計算可能なモデルに落とし込む","goal":"規範と実装の不整合を検出する","kind":"専門","faculties":["情報法経学部"]},{"name":"金融法・決済システム","code":"LE-103","description":"証券振替・決済・清算の制度設計","goal":"権利帰属と決済リスクを分析する","kind":"専門","faculties":["情報法経学部"]},{"name":"制度的復旧とAI監査","code":"LE-104","description":"誤処理の訂正・責任・ログ設計","goal":"復旧手順と監査証跡を設計する","kind":"統合演習","faculties":["情報法経学部"]},{"name":"環境システム概論","code":"SA-101","description":"環境・農業・地域の相互作用を学ぶ","goal":"資源循環と環境負荷を説明する","kind":"専門","faculties":["システム農学部"]},{"name":"農業GIS・リモートセンシング","code":"SA-102","description":"空間情報と観測データによる地域分析","goal":"土地利用と観測データを可視化する","kind":"専門","faculties":["システム農学部"]},{"name":"農業経済・食料供給網","code":"SA-103","description":"生産・物流・市場・食料安全保障","goal":"供給制約と価格変動を分析する","kind":"専門","faculties":["システム農学部"]},{"name":"農業システム設計演習","code":"SA-104","description":"観測・制度・資源配分の統合","goal":"地域条件に適合する設計を検証する","kind":"統合演習","faculties":["システム農学部"]},{"name":"対人援助の基礎","code":"SW-101","description":"支援関係と倫理・利用者の権利を学ぶ","goal":"利用者中心の支援を説明する","kind":"専門","faculties":["社会福祉学部"]},{"name":"社会保障法と財政","code":"SW-102","description":"給付・負担・制度財源を分析する","goal":"支援の権利と財政制約を区別する","kind":"専門","faculties":["社会福祉学部"]},{"name":"医療・福祉情報システム","code":"SW-103","description":"情報連携、個人情報、データ品質を扱う","goal":"安全な支援データの流れを設計する","kind":"専門","faculties":["社会福祉学部"]},{"name":"福祉政策評価","code":"SW-104","description":"介入の因果効果と公平性を検討する","goal":"評価指標と検証計画を作成する","kind":"統合演習","faculties":["社会福祉学部"]}],"snapshotDate":"2026-12-13"};

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const style=':root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#f8f9fb;color:#182336;font-family:system-ui,-apple-system,"Noto Sans JP",sans-serif;line-height:1.8}header{border-bottom:1px solid #dce1e9;background:#fff}nav{max-width:1080px;margin:auto;padding:18px 20px;display:flex;flex-wrap:wrap;gap:20px;align-items:center}nav a{font-weight:600;color:#1e3a8a;text-decoration:none}.brand{font-family:Georgia,serif;font-size:22px;margin-right:auto}main{max-width:1080px;padding:48px 20px 64px;margin:auto}h1{font-family:Georgia,"Noto Serif JP",serif;font-size:clamp(26px,5vw,40px);line-height:1.3;margin:0 0 14px}h2{font-size:20px;margin:4px 0 12px;line-height:1.45}h3{font-size:15px;margin:10px 0 4px}p{margin:0 0 12px}.sub{color:#536174;font-size:14px}.notice{border-left:3px solid #56719d;background:#eef2f8;padding:12px 16px;font-size:13px;margin:24px 0}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.faculty,.course{background:white;border:1px solid #dfe4eb;border-radius:8px;padding:22px;min-width:0;overflow-wrap:anywhere}.faculty{border-top:4px solid var(--accent)}.course{margin:12px 0}.course h2{font-size:18px}.goal{font-size:14px;color:#485468}.cta{display:inline-block;color:#1e3a8a;font-weight:bold;margin-top:18px}footer{border-top:1px solid #dce1e9;color:#5d697a;padding:22px 20px;text-align:center;font-size:12px;background:#fff}.group{margin-top:32px}.group>h2{border-bottom:1px solid #dce1e9;padding-bottom:10px}@media(max-width:640px){.grid{grid-template-columns:1fr}main{padding-top:30px}nav{gap:12px}.brand{width:100%;margin:0}.faculty,.course{padding:17px}}';
function render(data,syllabus,mode){
 const info=mode==='live'?'Notion API連携':'Notion承認済みデータのスナップショット（'+esc(data.snapshotDate)+'）';
 const notice='<div class="notice">独立した教育・研究構想の公開資料です。認可大学、学位・単位授与、学生募集、実際の開講を示すものではありません。</div>';
 const facCard=f=>'<article class="faculty" id="'+esc(f.slug)+'" style="--accent:'+esc(f.color)+'"><p class="sub">'+esc(f.kind)+'</p><h2>'+esc(f.name)+'</h2><p>'+esc(f.description)+'</p><h3>教育目標</h3><p class="goal">'+esc(f.goal)+'</p><a class="cta" href="/academics/syllabus/#'+esc(f.slug)+'">科目構想を見る →</a></article>';
 const courseCard=c=>'<article class="course"><p class="sub">'+esc(c.code)+' ／ '+esc(c.kind)+'</p><h2>'+esc(c.name)+'</h2><p>'+esc(c.description)+'</p><p class="goal">到達目標：'+esc(c.goal)+'</p></article>';
 const section=(name,slug,cs)=>'<section class="group" id="'+esc(slug)+'"><h2>'+esc(name)+'</h2>'+cs.map(courseCard).join('')+'</section>';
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