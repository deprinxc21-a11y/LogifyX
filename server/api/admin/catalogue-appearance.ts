import { getRecord, requireAdmin, getTablesDB, DATABASE_ID } from '../_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const ID = 'catalogue-appearance';
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };
function clean(input: any) {
  const value = input && typeof input === 'object' ? input : {};
  const oneOf = (key:string, values:string[], fallback:string) => values.includes(String(value[key])) ? String(value[key]) : fallback;
  const integer = (key:string, values:number[], fallback:number) => values.includes(Number(value[key])) ? Number(value[key]) : fallback;
  return {
    background:oneOf('background',['white','light','dark'],defaults.background),
    cardSize:oneOf('cardSize',['compact','medium','large'],defaults.cardSize),
    desktopColumns:integer('desktopColumns',[2,3,4],defaults.desktopColumns),
    mobileColumns:integer('mobileColumns',[1,2],defaults.mobileColumns),
    cardStyle:oneOf('cardStyle',['rounded','square','bordered'],defaults.cardStyle),
    imageSize:oneOf('imageSize',['small','medium','large'],defaults.imageSize),
    layout:oneOf('layout',['grid','list'],defaults.layout),
    showDescription:value.showDescription !== false,
    showRatings:value.showRatings !== false,
    showBadges:value.showBadges !== false,
    buttonColor:oneOf('buttonColor',['green','gold','navy'],defaults.buttonColor),
  };
}
export default async function handler(request: Request, response: Response) {
  try {
    await requireAdmin(request);
    if (request.method === 'GET') {
      const row = await getRecord('logifyx_banners', ID);
      let settings = defaults;
      if (row && typeof row.payload === 'string') { try { const parsed = JSON.parse(row.payload); if (parsed?.settings) settings = clean(parsed.settings); } catch {} }
      response.status(200).json({ settings }); return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error:'Method not allowed.' }); return; }
    const body = await request.json() as { settings?: unknown };
    const settings = clean(body.settings);
    const existing = await getRecord('logifyx_banners', ID);
    const now = new Date().toISOString();
    const record = { settings, updatedAt:now, createdAt:existing?.createdAt || now };
    if (existing) {
      await getTablesDB().updateRow({ databaseId:DATABASE_ID, tableId:'logifyx_banners', rowId:ID, data:{ payload:JSON.stringify(record), status:'active', createdAt:existing.createdAt || now }, permissions:['read("any")'] });
    } else {
      await getTablesDB().createRow({ databaseId:DATABASE_ID, tableId:'logifyx_banners', rowId:ID, data:{ payload:JSON.stringify(record), status:'active', createdAt:now }, permissions:['read("any")'] });
    }
    response.status(200).json({ saved:true, settings });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save catalogue appearance.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error:message });
  }
}
