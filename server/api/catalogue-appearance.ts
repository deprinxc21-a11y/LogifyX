import { getRecord, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };

const PUBLIC_SETTING_KEYS = new Set([
  'storeEnabled','catalogueEnabled','maintenanceMessage','emptyCatalogueMessage',
  'showOutOfStock','outOfStockText','stockDisplay','lowStockLevel',
  'disabledProductIds','disabledCategories','categoryOrder','categoryLayout','sort',
  'showAnnouncement','announcementText','announcementTextColor','showHeader','showSearch','showHeaderCart','showAccountLink',
  'homepageSectionOrder','showHero','heroTitle','heroSubtitle','heroButtonText',
  'showFeaturedOffers','showQuickLinks','quickLinksEnabled','quickLinksLayout','quickLinksGap',
  'hiddenBuiltInQuickLinks','quickLinksSize','quickLinksShape','quickLinksRadius',
  'quickLinksBackground','quickLinksText','quickLinksBorder','quickLinksTextSize','quickLinksIconSize','quickLinks',
  'showExtraServices','showTrustStrip','background','cardSize','cardStyle','imageSize','layout','buttonColor',
  'showDescription','showRatings','showBadges','showCategories','desktopColumns','tabletColumns','mobileColumns',
  'pageBackground','cardBackground','cardBorder','productName','descriptionColor','priceColor',
  'headerBackground','headerText','searchBackground','categoryActive','categoryInactive',
  'outOfStockBackground','badgeBackground','footerBackground','buyBackground','buyText','oldPriceColor',
  'buyButtonRadius','bottomNavBackground','bottomNavText','bottomNavActive','cardRadius','cardGap','cardPadding',
  'imageHeight','productTitleSize','cardHeight','imageRatio','showProductImage','showCategory','showProductName',
  'showDuration','showWarranty','showPrice','showOldPrice','showQuantity','showBuyButton','notifyMeText','buyButtonText',
  'showBottomNav','showFooter','footerDescription','socialLinks','footerCopyright'
]);

function publicSettings(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;
  const source = value as Record<string, unknown>;
  const safe: Record<string, unknown> = { ...defaults };
  for (const key of PUBLIC_SETTING_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const item = source[key];
    if (key === 'quickLinks' || key === 'socialLinks') {
      if (!Array.isArray(item)) continue;
      const fields = key === 'quickLinks'
        ? ['id','name','icon','url','imageUrl','enabled']
        : ['id','label','url','enabled'];
      safe[key] = item.slice(0, 100).filter(entry => entry && typeof entry === 'object' && !Array.isArray(entry))
        .map(entry => Object.fromEntries(fields.filter(field => {
          const v = (entry as Record<string, unknown>)[field];
          return typeof v === 'string' || typeof v === 'boolean';
        }).map(field => [field, typeof (entry as any)[field] === 'string' ? String((entry as any)[field]).slice(0, 1000) : (entry as any)[field]])));
      continue;
    }
    if (['disabledProductIds','disabledCategories','categoryOrder','homepageSectionOrder','hiddenBuiltInQuickLinks'].includes(key)) {
      if (Array.isArray(item)) safe[key] = item.slice(0, 200).filter(v => typeof v === 'string' || typeof v === 'number').map(v => String(v).slice(0, 120));
      continue;
    }
    if (typeof item === 'string') safe[key] = item.slice(0, 1000);
    else if (typeof item === 'boolean') safe[key] = item;
    else if (typeof item === 'number' && Number.isFinite(item)) safe[key] = item;
  }
  return safe;
}

export default async function handler(_request: Request, response: Response) {
  try {
    const row = await getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance');
    response.status(200).json({ settings: publicSettings(row?.settings) });
  } catch {
    response.status(200).json({ settings: defaults });
  }
}
