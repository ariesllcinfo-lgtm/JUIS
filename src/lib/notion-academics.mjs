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
