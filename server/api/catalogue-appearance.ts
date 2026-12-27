import { getRecord, type StoredRecord } from './_lib/appwrite.js';
type Response = { status: (code: number) => Response; json: (body: unknown) => void };
const defaults = { background:'white', cardSize:'compact', desktopColumns:3, mobileColumns:2, cardStyle:'rounded', imageSize:'medium', layout:'grid', showDescription:true, showRatings:true, showBadges:true, buttonColor:'green' };

// Only expose the storefront presentation and availability fields consumed by
// the public website. Admin-only or future private settings remain server-side.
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
    if (Object.prototype.hasOwnProperty.call(source, key)) safe[key] = source[key];
  }
  return safe;
}

export default async function handler(_request: Request, response: Response) {
  try {
    const row = await getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance');
    const settings = publicSettings(row?.settings);
    response.status(200).json({ settings });
  } catch {
    response.status(200).json({ settings: defaults });
  }
}
