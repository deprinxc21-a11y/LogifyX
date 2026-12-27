import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, X, Search, Grid2X2, MessageCircle, UserRound, Shield, LockKeyhole, Camera, Send, ChevronRight, Heart, Mail, Globe } from 'lucide-react';
import { api } from './api';

type Props = {
  title: string;
  detail: string;
  onClose: () => void;
  onRequireLogin: () => void;
  onSupport: (serviceType?: string) => void;
  isPage?: boolean;
  isLoggedIn?: boolean;
  onPurchaseLogs?: (product: { id:number; name:string; price:number; category:string }) => Promise<string | void>;
};

type ProviderOption = { id: string; name: string; price?: number; available?: number; image?: string; ratePerThousand?: number; marginPercent?: number; min?: number; max?: number };
type EsimPlan = { id:string; name:string; destination:string; locationCode:string; data:string; validity:string; price:number; priceNgn:number|null; currency:string; slug:string; packageCode:string };
const fallbackCountries = ['Nigeria', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'India', 'Indonesia', 'Brazil', 'South Africa'];
const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Telegram'];
const fallbackServices = ['WhatsApp', 'Telegram', 'Instagram', 'Facebook', 'Google', 'Other'];

// eSIM checkout always displays the single approved LogifyX OPay account.
const LOGIFYX_OPAY_ACCOUNT = { bankName: 'OPay', accountName: 'TIMOTHY CHISOM OGUGBUAJA', accountNumber: '6111768308' };

const SERVER2_PRICE_RULES: Record<string, Record<string, number>> = {
  'United States': {
    '*': 1215, 'Whatsapp': 1890, 'WhatsApp': 1890, 'WhatsApp PREMIUM': 4050,
    'Whatsapp Premium 2': 4050, 'WhatsApp STRONG': 7155, 'Telegram': 2700,
    'Signal': 1350, 'Signal 2': 1350, 'Alibaba': 1620, 'AliExpress': 1620
  },
  Canada: { 'Whatsapp': 1890, 'WhatsApp': 1890 },
  'Hong Kong': { Reddit: 1620, Telegram: 4725, Whatsapp: 13230, WhatsApp: 13230 },
  'United Kingdom': { Telegram: 3240, TikTok: 1620, Whatsapp: 5265, WhatsApp: 5265 }
};
const server2RetailPrice = (countryName: string, serviceName: string): number | null => {
  const rules = SERVER2_PRICE_RULES[countryName];
  if (!rules) return null;
  const exact = rules[serviceName] ?? rules[serviceName.trim()];
  if (Number.isFinite(exact)) return Number(exact);
  return rules['*'] ?? null;
};
const countryFlag = (item: ProviderOption) => {
  const code = (item.image || '').match(/\/([a-z]{2})\.(?:png|svg|webp)(?:\?|$)/i)?.[1]?.toUpperCase();
  if (code && code.length === 2) return String.fromCodePoint(...[...code].map(char => 127397 + char.charCodeAt(0)));
  return '🌐';
};
const customerServiceError = 'The request could not be completed. Please try again.';
const boostRetailTotal = (service: ProviderOption, quantity: number) => { const rate=Number(service.ratePerThousand||0); const margin=Number(service.marginPercent??35); const supplierCostKobo=Math.round(rate*quantity/1000*100); return Math.ceil(supplierCostKobo*(1+margin/100))/100; };
async function fetchServiceJson(path: string): Promise<any> {
  const response = await fetch(path, { cache: 'no-store', headers: { Accept: 'application/json' } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.success === false) {
    const code = String(data?.code || data?.reason || `HTTP_${response.status}`);
    const message = String(data?.error || data?.message || `Request failed (${code}).`);
    throw Object.assign(new Error(message), { status: response.status, data, code, path });
  }
  return data;
}
const describeServiceError = (error: any): string => {
  const data = error?.data || {};
  const status = Number(error?.status || 0);
  const code = String(data.code || data.reason || error?.code || (status ? `HTTP_${status}` : 'UNKNOWN_ERROR'));
  const raw = String(data.error || data.message || error?.message || '');
  if (status === 401 || /authentication|required.*sign.?in|unauthori[sz]ed/i.test(raw)) return 'Please login to continue.';
  if (/LOW_BALANCE|INSUFFICIENT_BALANCE/i.test(code) || /insufficient.*wallet|wallet.*insufficient/i.test(raw)) {
    const have = Number(data.balanceNaira ?? data.availableNaira ?? (Number(data.balanceKobo) / 100));
    const need = Number(data.requiredNaira ?? data.amountNaira ?? (Number(data.requiredKobo) / 100));
    if (Number.isFinite(have) && Number.isFinite(need) && need > 0) return `Insufficient wallet balance: You have ₦${have.toLocaleString('en-NG')}, you need ₦${need.toLocaleString('en-NG')}. Please top up your wallet.`;
    return 'Insufficient wallet balance. Please top up your wallet and try again.';
  }
  if (/OUT_OF_STOCK|NO_STOCK|STOCK_EMPTY/i.test(code) || /out of stock|sold out|no stock/i.test(raw)) return 'Out of stock. Please refresh the catalogue.';
  if (/SUPPLIER_INSUFFICIENT_FUNDS/i.test(code)) return 'This service is temporarily unavailable. Your LogifyX wallet has not been charged. Please try again shortly.';
  if (/SMS_CHECK_UPSTREAM_ERROR|SMS_CHECK_FAILED|SMS_CANCEL_UPSTREAM_ERROR|SMS_CANCEL_FAILED/i.test(code)) return 'We could not update this number right now. Please try again shortly.';
  if (status === 502 || status === 503 || status === 504 || /PROVIDER_DOWN|UPSTREAM/i.test(code)) return 'This service is temporarily unavailable. Please try again shortly.';
  if (status >= 500) return 'We could not complete this request right now. Please try again shortly.';
  // Never expose upstream supplier names, internal provider codes, or raw provider messages to customers.
  if (/xclusiveplugs|surepluglogs|supplier|provider|upstream|api[_ -]?key/i.test(raw)) return 'We could not complete this request. Please try again or contact LogifyX support.';
  return raw || 'We could not complete this request. Please try again.';
};
const serviceIcon = (name: string) => /whatsapp/i.test(name) ? '🟢' : /telegram/i.test(name) ? '✈️' : /gmail|google/i.test(name) ? '✉️' : /facebook/i.test(name) ? '📘' : /livescore/i.test(name) ? '⚽' : '🔹';
type SocialBrand = { slug:string; color:string; label:string };
const socialBrand = (name:string, category:string):SocialBrand|null => {
  const value=(name+' '+category).normalize('NFKD').toLowerCase().replace(/[\\u0300-\\u036f]/g,' ');
  const brands:[RegExp,string,string,string][]=[
    [/instagram|insta\\b/,'instagram','E4405F','IG'],
    [/facebook|\\bfb\\b/,'facebook','1877F2','f'],
    [/tiktok|tik tok/,'tiktok','000000','♪'],
    [/telegram/,'telegram','229ED9','TG'],
    [/youtube|\\byt\\b/,'youtube','FF0000','▶'],
    [/whatsapp|whats app/,'whatsapp','25D366','WA'],
    [/twitter|\\bx\\b/,'x','000000','X'],
    [/snapchat|snap\\b/,'snapchat','FFFC00','S'],
    [/discord/,'discord','5865F2','D'],
    [/reddit/,'reddit','FF4500','r'],
    [/pinterest|pin\\b/,'pinterest','E60023','P'],
    [/linkedin/,'linkedin','0A66C2','in'],
    [/threads/,'threads','000000','@'],
    [/twitch/,'twitch','9146FF','T'],
    [/spotify/,'spotify','1DB954','S'],
    [/google|gmail/,'google','4285F4','G'],
    [/microsoft|outlook|hotmail/,'microsoft','5E5E5E','M'],
    [/netflix/,'netflix','E50914','N'],
    [/canva/,'canva','00C4CC','C'],
    [/capcut/,'capcut','111111','C'],
    [/roblox/,'roblox','111111','R'],
    [/steam/,'steam','171A21','S'],
    [/apple|icloud/,'apple','000000','A'],
    [/chatgpt|openai/,'openai','10A37F','AI']
  ];
  const match=brands.find(([pattern])=>pattern.test(value));
  return match?{slug:match[1],color:'#'+match[2],label:match[3]}:null;
};
const socialLogo = (brand:SocialBrand, size=32) => {
  const circle=(background:string,foreground:string,icon:any)=> <span style={{display:'grid',placeItems:'center',width:size,height:size,borderRadius:'50%',background, color:foreground,flex:'0 0 auto'}}>{icon}</span>;
  if(brand.slug==='instagram') return <span style={{display:'grid',placeItems:'center',width:size,height:size,borderRadius:Math.round(size*.28),background:'linear-gradient(45deg,#FFDC80 0%,#FCAF45 18%,#F77737 36%,#F56040 48%,#C13584 70%,#833AB4 86%,#405DE6 100%)',color:'#fff',flex:'0 0 auto'}}><Camera size={size*.68} strokeWidth={2.5}/></span>;
  if(brand.slug==='facebook') return circle('#1877F2','#fff',<b style={{fontFamily:'Arial,sans-serif',fontSize:size*.82,fontWeight:900,lineHeight:1,marginTop:size*.12}}>f</b>);
  if(brand.slug==='telegram') return circle('#229ED9','#fff',<Send size={size*.62} fill="#fff" strokeWidth={1.6}/>);
  if(brand.slug==='whatsapp') return circle('#25D366','#fff',<MessageCircle size={size*.65} strokeWidth={2.5}/>);
  if(brand.slug==='youtube') return <span style={{display:'grid',placeItems:'center',width:size,height:size*.72,borderRadius:size*.2,background:'#FF0000',color:'#fff',fontSize:size*.48,lineHeight:1,flex:'0 0 auto'}}>▶</span>;
  return <span style={{position:'relative',display:'grid',placeItems:'center',width:size,height:size,flex:'0 0 auto'}}>
    <b aria-hidden="true" style={{position:'absolute',fontFamily:'Arial,sans-serif',fontSize:size*.55,fontWeight:900,color:brand.color,lineHeight:1}}>{brand.label}</b>
    <img src={`https://cdn.simpleicons.org/${brand.slug}/${brand.slug==='snapchat'?'000000':brand.color.slice(1)}`} alt="" loading="lazy" style={{position:'relative',width:'100%',height:'100%',objectFit:'contain',filter:brand.slug==='tiktok'?'drop-shadow(-2px -1px #25F4EE) drop-shadow(2px 1px #FE2C55)':'none'}} onError={event=>{event.currentTarget.style.display='none';}}/>
  </span>;
};
const socialProductIcon = (name:string, category:string, image?:string) => {
  const customImage=String(image||'').trim();
  if(customImage && (customImage.toLowerCase().startsWith('https://') || customImage.toLowerCase().startsWith('http://') || customImage.toLowerCase().startsWith('data:image/'))) {
    return <img src={customImage} alt="" loading="lazy" referrerPolicy="no-referrer" style={{width:38,height:38,objectFit:'contain',borderRadius:8}} onError={event=>{event.currentTarget.style.display='none';}}/>;
  }
  const value=(String(category||'')+' '+String(name||'')).toLowerCase();
  const brand=socialBrand(name,category);
  if(brand?.slug==='facebook' || /facebook|\\bfb\\b/.test(value)) return <span style={{display:'grid',placeItems:'center',width:38,height:38,borderRadius:'50%',background:'#1877F2',color:'#fff',fontFamily:'Arial,sans-serif',fontSize:32,fontWeight:900,lineHeight:1,paddingTop:3,boxSizing:'border-box'}}>f</span>;
  if(brand) return socialLogo(brand,38);
  if(/vpn|proxy/i.test(value)) return <ShieldCheck size={30} color="#1877F2" strokeWidth={2.4}/>;
  if(/text|message|sms/i.test(value)) return <MessageCircle size={30} color="#1877F2" strokeWidth={2.4}/>;
  return <Globe size={30} color="#64748b" strokeWidth={2.2}/>;
};
const boostPlatformPattern: Record<string,RegExp> = { Instagram:/instagram/i, TikTok:/tiktok/i, YouTube:/youtube/i, Facebook:/facebook/i, X:/twitter/i, Telegram:/telegram/i };
const boostActionPattern: Record<string,RegExp> = { Followers:/followers?/i, Likes:/likes?|reactions?|favourites?|favorites?/i, Views:/views?|plays?|impressions?|streams?/i, Comments:/comments?/i, Shares:/shares?|retweets?|reposts?/i, Subscribers:/subscribers?|members?/i };
const describeCatalogueError = (error:any) => { const status=Number(error?.status||0); const raw=String(error?.data?.error||error?.data?.message||error?.message||''); const code=String(error?.code||error?.data?.code||''); if(status===502||status===503||status===504||/UPSTREAM|PROVIDER_DOWN|NETWORK/i.test(code)) return 'This catalogue is temporarily unavailable. Please try again shortly.'; if(status>=500) return 'We could not load this catalogue right now. Please try again shortly.'; if(/xclusiveplugs|surepluglogs|supplier|provider|upstream|api[_ -]?key/i.test(raw)) return 'We could not load this catalogue. Please try again or contact LogifyX support.'; return raw || 'Could not load this catalogue. Please try again.'; };

function NumberHistory({ isLoggedIn, onRequireLogin }: { isLoggedIn:boolean; onRequireLogin:()=>void }) {
  const [orders,setOrders] = useState<any[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [cancelBusyId,setCancelBusyId] = useState('');
  const [cancelMessages,setCancelMessages] = useState<Record<string,string>>({});
  const load = async () => {
    setBusy(true); setError('');
    try {
      const response = await api.get('/api/numbers/orders');
      setOrders(Array.isArray(response.data.orders) ? response.data.orders : []);
    } catch (error) {
      setError(describeServiceError(error));
    } finally { setBusy(false); }
  };
  useEffect(() => { if (isLoggedIn) void load(); }, [isLoggedIn]);
  if (!isLoggedIn) return <div className="lx-history-gate"><p>Sign in to view your number orders securely.</p><button className="lx-panel-primary" onClick={onRequireLogin}>Sign in to continue <ArrowRight size={16}/></button></div>;
  return <div style={{display:'grid',gap:12}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
      <p style={{margin:0}}>Your recent LogifyX number orders.</p>
      <button type="button" onClick={()=>void load()} disabled={busy} style={{border:'1px solid #d8dee8',borderRadius:9,padding:'8px 12px',background:'#fff',color:'#102746',fontWeight:700}}>{busy?'Refreshing…':'Refresh'}</button>
    </div>
    {error&&<p role="alert" style={{color:'#a12626'}}>{error}</p>}
    {!busy&&!error&&!orders.length&&<p>No number orders yet.</p>}
    {orders.map(order=>{
      const status=String(order.status||'').toLowerCase();
      const canCancel=!!order.number&&!order.code&&String(order.paymentStatus||'').toLowerCase()==='provider_pending'&&!/^(completed|complete|success|successful|cancelled|canceled|expired|refunded|released|failed|cancel_pending)$/i.test(status);
      return <article key={order.id} style={{border:'1px solid #e1e7ef',borderRadius:13,padding:14,background:'#fff'}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}>
          <strong style={{color:'#102746'}}>{order.service || 'SMS activation'}{order.country ? ' · '+order.country : ''}</strong>
          <span style={{fontSize:12,fontWeight:800,color:'#8b672c'}}>{status.replaceAll('_',' ')}</span>
        </div>
        {order.number&&<p style={{margin:'9px 0 4px'}}>Number: <strong>{order.number}</strong></p>}
        {order.code&&<p style={{margin:'4px 0'}}>Verification code: <strong style={{fontSize:18,letterSpacing:'.08em'}}>{order.code}</strong></p>}
        <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',fontSize:12,color:'#68778b',marginTop:8}}>
          <span>₦{Number(order.priceNaira||0).toLocaleString('en-NG')}</span>
          <span>{order.createdAt ? new Date(order.createdAt).toLocaleString() : ''}</span>
        </div>
        {canCancel&&<button type="button" onClick={async()=>{
          if(cancelBusyId)return;
          if(!window.confirm('Cancel this number activation? The supplier must confirm cancellation before the reserved amount is returned to your LogifyX wallet.'))return;
          setCancelBusyId(order.id);setCancelMessages(current=>({...current,[order.id]:''}));
          try{
            const {data}=await api.post('/api/numbers/cancel',{orderId:order.id});
            setCancelMessages(current=>({...current,[order.id]:data.message||'Cancellation status updated.'}));
            await load();
          }catch(error){
            setCancelMessages(current=>({...current,[order.id]:describeServiceError(error)}));
          }finally{setCancelBusyId('');}
        }} disabled={cancelBusyId===order.id} style={{marginTop:10,minHeight:38,border:'1px solid #b42318',borderRadius:8,background:'#fff',color:'#a32121',fontWeight:800,padding:'8px 12px',cursor:'pointer'}}>
          {cancelBusyId===order.id?'Submitting cancellation…':'Cancel number'}
        </button>}
        {cancelMessages[order.id]&&<small role="status" style={{display:'block',marginTop:7,color:'#8a5a16'}}>{cancelMessages[order.id]}</small>}
      </article>;
    })}
  </div>;
}

export default function ServicePanel({ title, detail, onClose, onRequireLogin, onSupport, isPage = false, isLoggedIn = false, onPurchaseLogs }: Props) {
  const [country, setCountry] = useState('United States');
  const [service, setService] = useState('WhatsApp');
  const [countrySearch, setCountrySearch] = useState('');
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceDropdownOpen, setServiceDropdownOpen] = useState(false);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [availabilityResult, setAvailabilityResult] = useState<any>(null);
   const [selectedNumberServerId, setSelectedNumberServerId] = useState('logifyx:1');
  const [availabilityError, setAvailabilityError] = useState('');
  const [numberPurchaseBusy, setNumberPurchaseBusy] = useState(false);
  const [numberPurchaseResult, setNumberPurchaseResult] = useState<any>(null);
  const [numberPurchaseError, setNumberPurchaseError] = useState('');
  const [numberCodeBusy, setNumberCodeBusy] = useState(false);
  const [numberCancelBusy, setNumberCancelBusy] = useState(false);
  const [numberCancelMessage, setNumberCancelMessage] = useState('');
  const [numberCopyMessage, setNumberCopyMessage] = useState('');
  const [platform, setPlatform] = useState('Instagram');
  const [action, setAction] = useState('Followers');
  const [target, setTarget] = useState('');
  const [quantity, setQuantity] = useState('100');
  const [duration, setDuration] = useState('7 days');
  const [proxyType, setProxyType] = useState('Residential');
  const [esimPlans, setEsimPlans] = useState<EsimPlan[]>([]);
  const [esimDestination, setEsimDestination] = useState('All destinations');
  const [esimLoading, setEsimLoading] = useState(false);
  const [esimError, setEsimError] = useState('');
  const [esimCheckout, setEsimCheckout] = useState<{reference:string;amount:number;bank:{bankName:string;accountName:string;accountNumber:string}}|null>(null);
  const [esimCheckoutBusy, setEsimCheckoutBusy] = useState(false);
  const [esimCheckoutError, setEsimCheckoutError] = useState('');
  const [esimTransferReference, setEsimTransferReference] = useState('');
  const [esimTransferBusy, setEsimTransferBusy] = useState(false);
  const [esimTransferSubmitted, setEsimTransferSubmitted] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [providerCountries, setProviderCountries] = useState<ProviderOption[]>([]);
  const [providerServices, setProviderServices] = useState<ProviderOption[]>([]);
  const [boostCategories, setBoostCategories] = useState<string[]>([]);
  const [availableBoostCategories, setAvailableBoostCategories] = useState<string[]>([]);
  const [boostCatalogueRows, setBoostCatalogueRows] = useState<any[]>([]);
  const [boostServices, setBoostServices] = useState<ProviderOption[]>([]);
  const [boostContinueReady, setBoostContinueReady] = useState(false);
  const [boostPurchaseBusy, setBoostPurchaseBusy] = useState(false);
  const [boostQuote, setBoostQuote] = useState<{serviceId:string;quantity:number;amountNaira:number}|null>(null);
  const [boostQuoteBusy, setBoostQuoteBusy] = useState(false);
  const [boostPurchaseResult, setBoostPurchaseResult] = useState<any>(null);
  const [boostPurchaseError, setBoostPurchaseError] = useState('');
  const [boostOrders, setBoostOrders] = useState<any[]>([]);
  const [boostOrdersLoading, setBoostOrdersLoading] = useState(false);
  const [boostOrdersError, setBoostOrdersError] = useState('');
  const [boostOrderActions, setBoostOrderActions] = useState<Record<string,string>>({});
  const [boostOrderMessages, setBoostOrderMessages] = useState<Record<string,string>>({});
  const [boostCategory, setBoostCategory] = useState('');
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [catalogueRetry, setCatalogueRetry] = useState(0);
  const [logsProducts, setLogsProducts] = useState<Array<{id:number;name:string;price:number;category:string;stock:number;image?:string;description:string;purchasable:boolean;currency:string}>>([]);
  const [logsCategories, setLogsCategories] = useState<Array<{id:number;name:string;count:number}>>([]);
  const [logsCategory, setLogsCategory] = useState('All services');
  const [logsSearch, setLogsSearch] = useState('');
  const [logsMarginPercent, setLogsMarginPercent] = useState<number | null>(null);
  const [selectedLogsProduct, setSelectedLogsProduct] = useState<{id:number;name:string;price:number;category:string;stock:number;description:string;purchasable:boolean;currency:string}|null>(null);
  const [logsPurchaseBusy, setLogsPurchaseBusy] = useState(false);
  const [logsPurchaseMessage, setLogsPurchaseMessage] = useState('');
  const [selectedCustomServiceType, setSelectedCustomServiceType] = useState('');

  const usesNumberProvider = title === 'Buy Numbers' || title === 'Temporary SMS';
  const usesBoostProvider = title === 'Boost Socials';
  const selectedBoostService = boostServices.find(item => item.id === service);
  const quantityValue = Number(quantity);
  const quantityValid = Number.isInteger(quantityValue) && quantityValue > 0 && (!selectedBoostService?.min || quantityValue >= selectedBoostService.min) && (!selectedBoostService?.max || quantityValue <= selectedBoostService.max);


  // Keep an active SMS activation refreshed while the customer waits for an OTP.
  // The authenticated check endpoint owns provider reconciliation and wallet capture/release.
  useEffect(() => {
    if (!usesNumberProvider || !isLoggedIn || !numberPurchaseResult?.id || numberPurchaseResult?.code) return;
    const terminal = /^(completed|cancelled|canceled|expired|refunded|failed)$/i.test(String(numberPurchaseResult.status || ''));
    if (terminal) return;
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (busy || !active) return;
      busy = true;
      try {
        const { data } = await api.post('/api/numbers/check', { orderId: numberPurchaseResult.id });
        if (active) setNumberPurchaseResult((current: any) =>
          current?.id === numberPurchaseResult.id ? { ...current, ...data } : current
        );
      } catch {
        // A temporary provider/network error should not discard the active number.
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => { active = false; window.clearInterval(timer); };
  }, [usesNumberProvider, isLoggedIn, numberPurchaseResult?.id, numberPurchaseResult?.status, numberPurchaseResult?.code]);


  useEffect(() => {
    if (!usesNumberProvider) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    const loadCountries = selectedNumberServerId === 'logifyx:2'
      ? fetchServiceJson('/api/numbers/catalogue?action=countries').then((payload:any) => {
          const source = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
          return Object.entries(source || {}).map(([id,name]) => {
            const serviceName = String(name);
            const countryName = providerCountries.find(item => item.id === country)?.name || '';
            const price = server2RetailPrice(countryName, serviceName);
            return {id:String(id),name:serviceName,price:price ?? undefined};
          });
        })
      : fetchServiceJson('/api/xclusiveplugs/sms-countries?server_id=1').then((data:any) => {
          const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
          return rows.map((row:any) => ({id:String(row.country_id ?? row.id),name:String(row.country_name ?? row.name ?? row.country ?? ''),image:row.image||row.flag||undefined}));
        });
    loadCountries.then((options:any[]) => {
        if (!active) return;
        setProviderCountries(options.filter((row:any) => row.id && row.name));
        if (options.length) setCountry(current => options.some(item => item.id === current) ? current : (options.find(item => /united states/i.test(item.name)) || options[0]).id);
        if (!options.length) setCatalogueError('The selected number server returned no supported countries. Please try again later.');
      })
      .catch(error => { if (active) setCatalogueError(describeServiceError(error)); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [usesNumberProvider, catalogueRetry, selectedNumberServerId]);

  useEffect(() => {
    if (!usesNumberProvider || !providerCountries.length || !providerCountries.some(item => item.id === country)) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    setProviderServices([]);
    const loadServices = selectedNumberServerId === 'logifyx:2'
      ? fetchServiceJson('/api/numbers/catalogue?action=services&country=' + encodeURIComponent(country)).then((payload:any) => {
          const source = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
          const countryName = String(providerCountries.find((item:any) => item.id === country)?.name || '');
          const server2Prices:Record<string,Record<string,number>> = {
            'United States': {'*':1215,'Whatsapp':1890,'WhatsApp':1890,'WhatsApp PREMIUM':4050,'Whatsapp Premium 2':4050,'WhatsApp STRONG':7155,'Telegram':2700,'Signal':1350,'Signal 2':1350,'Alibaba':1620,'AliExpress':1620},
            'Canada': {'Whatsapp':1890,'WhatsApp':1890},
            'Hong Kong': {'Reddit':1620,'Telegram':4725,'Whatsapp':13230,'WhatsApp':13230},
            'United Kingdom': {'Telegram':3240,'TikTok':1620,'Whatsapp':5265,'WhatsApp':5265}
          };
          const withPrice = (id:string,name:string) => {
            const rules = server2Prices[countryName] || {};
            const price = rules[name] ?? rules[name.trim()] ?? rules['*'] ?? 0;
            return {id,name,price:Number(price)};
          };
          if (Array.isArray(source)) return source.map((row:any) => withPrice(String(row.service_id ?? row.id),String(row.service_name ?? row.name ?? row.service ?? '')));
          return Object.entries(source || {}).map(([id,name]) => withPrice(String(id),String(name)));
        })
      : fetchServiceJson('/api/xclusiveplugs/sms-services?server_id=1&country_id=' + encodeURIComponent(country)).then((data:any) => {
          const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
          return rows.map((row:any) => ({id:String(row.service_id ?? row.id),name:String(row.service_name ?? row.name ?? ''),image:row.image||row.logo||undefined,price:Number(row.customer_price),available:Number(row.available_quantity)}));
        });
    loadServices.then((options:any[]) => {
        if (!active) return;
        setProviderServices(options.filter((row:any) => row.id && row.name));
        if (options.length) setService(current => options.some(item => item.id === current) ? current : (options.find(item => /livescore/i.test(item.name)) || options.find(item => /whatsapp/i.test(item.name)) || options[0]).id);
        if (!options.length) setCatalogueError('No SMS services are currently listed for this country. Choose another country or try again later.');
      })
      .catch(error => { if (active) setCatalogueError(describeServiceError(error)); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [country, providerCountries, usesNumberProvider, catalogueRetry, selectedNumberServerId]);



  useEffect(() => {
    if (title !== 'Social Logs') return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    Promise.allSettled([
      fetch('/api/xclusiveplugs/logs-parent-categories', { cache: 'no-store' }).then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || 'Could not load supplier categories.'); return p; }),
      fetch('/api/logs-pricing', { cache: 'no-store' }).then(async r => { const p = await r.json(); if (!r.ok) throw new Error(p.error || 'Could not load pricing.'); return p; })
    ]).then(async ([parentsResult, pricingResult]) => {
      if (!active) return;
      if (parentsResult.status !== 'fulfilled') throw parentsResult.reason;
      const parentsPayload = parentsResult.value;
      // A pricing outage must not hide the supplier catalogue. Show listings
      // without prices and keep purchases disabled until markup is available.
      const pricingPayload = pricingResult.status === 'fulfilled' ? pricingResult.value : null;
      const configuredMargin = pricingPayload?.marginPercent;
      setLogsMarginPercent(Number.isFinite(Number(configuredMargin)) && configuredMargin !== null ? Number(configuredMargin) : null);
      const rowsFrom = (payload: any): any[] => {
        if (Array.isArray(payload)) return payload;
        const candidates = [payload?.data, payload?.data?.data, payload?.data?.categories, payload?.data?.products, payload?.categories, payload?.products];
        return candidates.find(Array.isArray) || [];
      };
      const parents = rowsFrom(parentsPayload);
      // Preserve every named supplier category; query all categories with usable IDs.
      const namedParents = parents.filter((p: any) => String(p.name || '').trim());
      const queryableParents = namedParents.filter((p: any) => Number(p.id) > 0);
      setLogsCategories(namedParents.map((p: any) => ({ id: Number(p.id) || 0, name: String(p.name), count: Number(p.available_categories_count) || 0 })));
      // Fetch each parent separately because the supplier paginates category results.
      const productResults = await Promise.allSettled(queryableParents.map(async parent => {
        const fetchPage = async (page: number) => {
          const response = await fetch('/api/xclusiveplugs/logs-categories?parent_category_id=' + encodeURIComponent(String(parent.id)) + '&page=' + page, { cache: 'no-store' });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error || 'Could not load supplier products.');
          return payload;
        };
        const firstPage = await fetchPage(1);
        const reportedPageCount = Math.max(1, Number(firstPage?.meta?.last_page ?? firstPage?.pagination?.last_page ?? 1) || 1);
        // Bound total work per parent, but never silently describe a capped catalogue as complete.
        const maxPagesPerParent = 500;
        const pageCount = Math.min(maxPagesPerParent, reportedPageCount);
        const firstRows = rowsFrom(firstPage);
        const laterRows: any[] = [];
        // Fetch in small batches to avoid overwhelming the supplier API.
        for (let start = 2; start <= pageCount; start += 10) {
          const end = Math.min(pageCount, start + 9);
          const batch = await Promise.all(Array.from({ length: end - start + 1 }, (_, index) => fetchPage(start + index)));
          laterRows.push(...batch.flatMap(payload => rowsFrom(payload)));
        }
        return {
          ...firstPage,
          data: [...firstRows, ...laterRows],
          _logifyxPaginationIncomplete: reportedPageCount > maxPagesPerParent
        };
      }));
      const successfulProducts = productResults.filter((result): result is PromiseFulfilledResult<any> => result.status === 'fulfilled');
      if (successfulProducts.length === 0 && queryableParents.length > 0) {
        const failed = productResults.find((result): result is PromiseRejectedResult => result.status === 'rejected');
        throw failed?.reason || new Error('Could not load supplier products.');
      }
      const rows = successfulProducts.flatMap(result => rowsFrom(result.value));
      const someCategoriesFailed = productResults.some(result => result.status === 'rejected');
      const paginationWasCapped = successfulProducts.some(result => result.value?._logifyxPaginationIncomplete === true);
      if ((someCategoriesFailed || paginationWasCapped) && active) {
        const warnings = [
          someCategoriesFailed ? 'Some supplier categories could not be loaded.' : '',
          paginationWasCapped ? 'At least one category exceeds the safe 500-page loading limit; the catalogue is incomplete.' : ''
        ].filter(Boolean);
        setCatalogueError(warnings.join(' ') + ' Available listings are shown where loading succeeded. Please retry later.');
      }
      // No keyword, platform, category, currency or stock filtering: preserve every
      // supplier row. Invalid price/stock/ID data makes a row display-only, not invisible.
      setLogsProducts(rows.map((p: any) => {
        const parentId = Number(p.parent_category?.id ?? p.parent_category_id ?? p.parent_id);
        const parentName = String(p.parent_category?.name ?? p.parent_category_name ?? p.category?.name ?? namedParents.find((parent: any) => Number(parent.id) === parentId)?.name ?? 'Services');
        const supplierPrice = Number(p.price);
        const currency = String(p.currency || 'NGN').toUpperCase();
        const validPrice = Number.isFinite(supplierPrice) && supplierPrice > 0 && currency === 'NGN';
        const validMargin = configuredMargin !== null && configuredMargin !== undefined && Number.isFinite(Number(configuredMargin));
        const stockValue = Number(p.available_quantity ?? p.stock);
        return {
          id: Number(p.id) || 0,
          name: String(p.name || 'Supplier service'),
          supplierPrice: Number.isFinite(supplierPrice) ? supplierPrice : 0,
          price: validPrice && validMargin ? Math.round(supplierPrice * (1 + Number(configuredMargin) / 100)) : 0,
          category: parentName,
          stock: Number.isFinite(stockValue) ? stockValue : 0,
          image: typeof (p.image ?? p.image_url) === 'string' ? String(p.image ?? p.image_url) : undefined,
          description: String(p.description || ''),
          parentId,
          currency,
          purchasable: Number(p.id) > 0 && validPrice && validMargin && Number.isFinite(stockValue) && stockValue > 0
        };
      }));
    }).catch(() => {
      if (active) setCatalogueError(customerServiceError);
    }).finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [title]);

  useEffect(() => {
    if (title !== 'eSIM') return;
    let active = true;
    setEsimLoading(true); setEsimError('');
    fetch('/api/esimtrade/plans', { cache: 'no-store' })
      .then(async response => { const payload = await response.json(); if (!response.ok) throw new Error(customerServiceError); return payload; })
      .then(payload => {
        if (!active) return;
        const rows = Array.isArray(payload?.plans) ? payload.plans : [];
        const normalized = rows.map((row: any, index: number) => {
          const location = String(row.locationName ?? row.countryName ?? row.destination ?? row.location ?? row.regionName ?? row.locationCode ?? 'Other destinations');
          const volume = row.volume ?? row.data ?? row.dataAllowance ?? row.dataVolume ?? '';
          const durationValue = row.duration ?? row.validity ?? '';
          const durationUnit = row.durationUnit ?? row.duration_unit ?? 'days';
          const currency = String(row.currencyCode ?? row.currency ?? '').toUpperCase();
          return { id:String(row.packageCode ?? row.slug ?? row.id ?? index), name:String(row.name ?? row.packageName ?? 'eSIM data plan'), destination:location, locationCode:String(row.locationCode ?? ''), data:String(volume).trim() ? (/^[0-9.]+$/.test(String(volume)) ? String(volume) + ' GB' : String(volume)) : 'Data allowance not specified', validity:String(durationValue).trim() ? String(durationValue) + ' ' + String(durationUnit) : 'Validity not specified', price:Number(row.retailPrice ?? row.price), priceNgn:row.retailPriceNgn == null ? null : Number(row.retailPriceNgn), currency, slug:String(row.slug ?? ''), packageCode:String(row.packageCode ?? '') } as EsimPlan;
        }).filter((item: EsimPlan) => item.id && item.name && item.destination && Number.isFinite(item.price));
        setEsimPlans(normalized); if (!normalized.length) setEsimError(customerServiceError);
      })
      .catch(() => { if (active) setEsimError(customerServiceError); })
      .finally(() => { if (active) setEsimLoading(false); });
    return () => { active = false; };
  }, [title]);
  useEffect(() => {
    if (!usesBoostProvider) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    setBoostCatalogueRows([]);
    setBoostServices([]);
    fetchServiceJson('/api/xclusiveplugs/smm-services')
      .then(payload => {
        if (!active) return;
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        if (!rows.length) throw new Error('The supplier returned an empty Boost Socials catalogue.');
        setBoostCatalogueRows(rows);
        const categories: string[] = Array.from(new Set<string>(rows.map((row:any)=>String(row.category||'').trim()).filter((value:string)=>Boolean(value)))).sort((a,b)=>a.localeCompare(b));
        setBoostCategories(categories);
      })
      .catch(error => { if (active) setCatalogueError(describeCatalogueError(error)); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [usesBoostProvider, catalogueRetry]);

  // Categories must match both the selected social platform and promotion type.
  useEffect(() => {
    if (!usesBoostProvider || !boostCatalogueRows.length) return;
    const platformPattern = boostPlatformPattern[platform] || new RegExp(platform,'i');
    const actionPattern = boostActionPattern[action] || new RegExp(action,'i');
    const matching = boostCategories.filter(category => platformPattern.test(category) && actionPattern.test(category));
    setAvailableBoostCategories(matching);
    setBoostServices([]);
    setService('');
    setBoostQuote(null);
    setBoostContinueReady(false);
    setBoostCategory(current => matching.includes(current) ? current : (matching[0] || ''));
    if (!matching.length) setCatalogueError(`No ${platform} ${action.toLowerCase()} categories are currently available.`);
    else setCatalogueError('');
  }, [platform, action, boostCatalogueRows, boostCategories, usesBoostProvider]);

  useEffect(() => {
    if (!usesBoostProvider || !selectedBoostService || !quantityValid) {
      setBoostQuote(null);
      setBoostQuoteBusy(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setBoostQuoteBusy(true);
      try {
        const { data } = await api.get('/api/xclusiveplugs/boost-quote?serviceId=' + encodeURIComponent(selectedBoostService.id) + '&quantity=' + encodeURIComponent(String(quantityValue)));
        if (active && Number(data.amountNaira) > 0) setBoostQuote({ serviceId:selectedBoostService.id, quantity:quantityValue, amountNaira:Number(data.amountNaira) });
      } catch (error) {
        if (active) setBoostQuote(null);
      } finally {
        if (active) setBoostQuoteBusy(false);
      }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [usesBoostProvider, selectedBoostService?.id, quantityValue, quantityValid]);

  useEffect(() => {
    if (!usesBoostProvider || !boostCategory || !boostCatalogueRows.length) return;
    const options = boostCatalogueRows.filter((row:any) => String(row.category ?? '').trim() === boostCategory)
      .map((row:any) => ({ id:String(row.service_id ?? row.id ?? ''), name:String(row.service_name ?? row.name ?? ''), ratePerThousand:Number(row.rate_per_1000 ?? row.rate ?? row.price_per_1000), marginPercent:Number(row.customer_margin_percent ?? 35), min:Number(row.min ?? row.min_quantity), max:Number(row.max ?? row.max_quantity) }))
      .filter((row:ProviderOption) => row.id && row.name);
    setBoostServices(options);
    setService(options.length === 1 ? options[0].id : '');
    setBoostContinueReady(false);
    if (!options.length) setCatalogueError('No Boost Socials services are listed in this category. Choose another category or try again later.');
    else setCatalogueError('');
  }, [boostCategory, boostCatalogueRows, usesBoostProvider]);

  useEffect(() => {
    if (!usesBoostProvider || !isLoggedIn) return;
    let active = true;
    let busy = false;
    const refreshOrders = async (showLoading = false) => {
      if (busy || !active) return;
      busy = true;
      if (showLoading) setBoostOrdersLoading(true);
      setBoostOrdersError('');
      try {
        const { data } = await api.get('/api/xclusiveplugs/boost-orders');
        if (active) setBoostOrders(Array.isArray(data?.orders) ? data.orders : []);
      } catch (error) {
        if (active && showLoading) setBoostOrdersError(describeServiceError(error));
      } finally {
        busy = false;
        if (active && showLoading) setBoostOrdersLoading(false);
      }
    };
    void refreshOrders(true);
    const timer = window.setInterval(() => void refreshOrders(false), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [usesBoostProvider, isLoggedIn, boostPurchaseResult]);

  const manageBoostCancellation = async (order:any) => {
    const action = order.cancelRequested ? 'check' : 'cancel';
    setBoostOrderActions(current => ({...current,[order.id]:action}));
    setBoostOrderMessages(current => ({...current,[order.id]:''}));
    try {
      const {data} = await api.post('/api/xclusiveplugs/boost-cancel',{orderId:order.id,action});
      setBoostOrderMessages(current => ({...current,[order.id]:data.message || 'Cancellation status updated.'}));
      const refreshed = await api.get('/api/xclusiveplugs/boost-orders');
      setBoostOrders(Array.isArray(refreshed.data?.orders)?refreshed.data.orders:[]);
    } catch(error) {
      setBoostOrderMessages(current => ({...current,[order.id]:describeServiceError(error)}));
    } finally {
      setBoostOrderActions(current => {const next={...current};delete next[order.id];return next;});
    }
  };

  const buyBoost = async (selected: ProviderOption, link: string, count: number) => {
    if (!isLoggedIn) { onRequireLogin(); return; }
    if (boostPurchaseBusy || boostPurchaseResult) return;
    setBoostPurchaseBusy(true); setBoostPurchaseError('');
    try {
      const idempotencyKey = crypto.randomUUID().replace(/-/g, '');
      const { data } = await api.post('/api/xclusiveplugs/boost-purchase', { serviceId: selected.id, link, quantity: count, idempotencyKey });
      setBoostPurchaseResult(data.order || data);
    } catch (error) {
      setBoostPurchaseError(describeServiceError(error));
    } finally { setBoostPurchaseBusy(false); }
  };

  const field = (label: string, child: React.ReactNode) => <label className="lx-service-field"><span>{label}</span>{child}</label>;
  const select = (value: string, setter: (v: string) => void, options: string[]) => <select value={value} onChange={e => setter(e.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select>;
  const unavailable = <div className="lx-provider-status" role="status"><ShieldCheck size={17}/><span><b>Service temporarily unavailable</b><small>This service is temporarily unavailable. Please chat with us on WhatsApp.</small></span></div>;
  const submit = (event: React.FormEvent) => event.preventDefault();
  const copyActivationNumber = async () => {
    const value = String(numberPurchaseResult?.number || '').trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setNumberCopyMessage('Number copied.');
    } catch {
      setNumberCopyMessage('Select and copy the number manually.');
    }
  };

  let form: React.ReactNode = null;
  if (usesNumberProvider) {
    const countryOptions = providerCountries.length ? providerCountries : [];
    const serviceOptions = providerServices.length ? providerServices : [];
    const popularCountries = ['Nigeria', 'United States', 'United Kingdom', 'Canada'];
    const popularServices = ['WhatsApp', 'Telegram', 'Gmail', 'Facebook'];
    const visibleCountries = countryOptions.filter(item => item.name.toLowerCase().includes(countrySearch.trim().toLowerCase()));
    const visibleServices = serviceOptions.filter(item => item.name.toLowerCase().includes(serviceSearch.trim().toLowerCase()));
    const buyNumber = async () => {
      if (!isLoggedIn) { onRequireLogin(); return; }
      if (!availabilityResult?.available || numberPurchaseBusy) return;
      setNumberPurchaseBusy(true); setNumberPurchaseError('');
      try {
        const idempotencyKey = crypto.randomUUID().replace(/-/g, '');
        const { data } = await api.post('/api/numbers/purchase', { countryId: availabilityResult.countryId || country, serviceId: availabilityResult.serviceId || service, customerPrice: availabilityResult.price, serverId: selectedNumberServerId === 'logifyx:2' ? 2 : 1, idempotencyKey });
        setNumberPurchaseResult(data.order || data);
      } catch (error: any) {
        const data = error?.data || {};
        if (data.reason === 'PRICE_CHANGED' && Number(data.price) > 0) {
          setAvailabilityResult((current:any) => ({ ...current, available: true, reason: null, price: Number(data.price), servers: (current?.servers || []).map((server:any) => ({ ...server, price: Number(data.price) })) }));
          setNumberPurchaseError('Price updated to ₦' + Number(data.price).toLocaleString('en-NG') + ' — review the new price and tap Buy Now to continue.');
        } else if (data.reason === 'LOW_BALANCE') {
          setAvailabilityResult((current:any) => ({ ...current, available: false, reason: 'LOW_BALANCE', message: data.message }));
          setNumberPurchaseError(describeServiceError(error));
        } else setNumberPurchaseError(customerServiceError);
      }
      finally { setNumberPurchaseBusy(false); }
    };
    const cancelNumberActivation = async () => {
      if(!numberPurchaseResult?.id||numberCancelBusy||numberPurchaseResult?.code)return;
      if(!window.confirm('Cancel this number activation? The supplier must confirm cancellation before the reserved amount is returned to your LogifyX wallet.'))return;
      setNumberCancelBusy(true);setNumberCancelMessage('');
      try{
        const {data}=await api.post('/api/numbers/cancel',{orderId:numberPurchaseResult.id});
        setNumberPurchaseResult((current:any)=>({...current,...data}));
        setNumberCancelMessage(data.message||'Cancellation status updated.');
      }catch(error){
        setNumberCancelMessage(describeServiceError(error));
      }finally{setNumberCancelBusy(false);}
    };
    const checkNumberCode = async () => {
      if (!numberPurchaseResult?.id || numberCodeBusy) return;
      setNumberCodeBusy(true); setNumberPurchaseError('');
      try {
        const { data } = await api.post('/api/numbers/check', { orderId: numberPurchaseResult.id });
        setNumberPurchaseResult((current:any) => ({ ...current, ...data }));
      } catch (error) { setNumberPurchaseError(describeServiceError(error)); }
      finally { setNumberCodeBusy(false); }
    };
    const checkAvailability = async () => {
      if (!country || !service || availabilityBusy) return;
      setAvailabilityBusy(true); setAvailabilityError(''); setAvailabilityResult(null); setNumberPurchaseResult(null); setNumberPurchaseError('');
      try {
        const params = new URLSearchParams({ country, service, serverId: selectedNumberServerId === 'logifyx:2' ? '2' : '1' });
        const response = await fetch('/api/numbers/availability?' + params.toString(), { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok && !payload.reason) throw Object.assign(new Error(payload.message || payload.error || 'Provider request failed.'), { status: response.status, data: payload, code: payload.code || payload.reason || `HTTP_${response.status}` });
        const providerServers = Array.isArray(payload?.servers) ? payload.servers.filter((server: any) => server?.serverId === 2 || server?.id === 'logifyx:2' || (server?.enabled !== false && server?.disabled !== true && server?.available !== false)).map((server: any) => { const isServerTwo = server?.serverId === 2 || server?.id === 'logifyx:2'; return { ...server, id: isServerTwo ? 'logifyx:2' : 'logifyx:1', serverId: isServerTwo ? 2 : 1, name: isServerTwo ? 'Server 2' : 'Server 1', provider: 'logifyx', enabled: server?.enabled !== false && server?.disabled !== true, available: server?.available !== false && server?.disabled !== true }; }) : []; const publicServers = providerServers.some((server:any) => server.serverId === 2) ? providerServers : [...providerServers, { id: 'logifyx:2', serverId: 2, name: 'Server 2', provider: 'logifyx', enabled: false, available: false }];
        setAvailabilityResult({ ...payload, servers: publicServers });
      } catch (error) {
        setAvailabilityResult({ available: false, reason: 'PROVIDER_DOWN', message: describeServiceError(error) });
      } finally { setAvailabilityBusy(false); }
    };
    form = <form className="lx-service-form" onSubmit={event => { event.preventDefault(); void checkAvailability(); }}>
      {field('Number server', <select value={selectedNumberServerId} onChange={event => { setSelectedNumberServerId(event.target.value); setProviderCountries([]); setProviderServices([]); setCountry(''); setService(''); setAvailabilityResult(null); setCatalogueError(''); }}>
        <option value="logifyx:1">Server 1</option>
        <option value="logifyx:2">Server 2</option>
      </select>)}
      {field('Country', <div className="lx-search-select">
        <input type="search" role="combobox" aria-expanded={countryDropdownOpen} aria-controls="lx-country-options" value={countrySearch || countryOptions.find(item=>item.id===country)?.name || ''} onFocus={()=>{setCountrySearch('');setCountryDropdownOpen(true);}} onChange={e=>{setCountrySearch(e.target.value);setCountryDropdownOpen(true);}} placeholder="Search country..." aria-label="Search country" autoComplete="off" />
        {countryDropdownOpen && <div id="lx-country-options" className="lx-search-options" role="listbox">
          {visibleCountries.map(item=><button type="button" role="option" aria-selected={country===item.id} key={item.id} onMouseDown={event=>event.preventDefault()} onClick={()=>{setCountry(item.id);setCountrySearch('');setCountryDropdownOpen(false);setAvailabilityResult(null);}}>{popularCountries.some(name=>name.toLowerCase()===item.name.toLowerCase())?'★ ':''}{countryFlag(item)} {item.name}</button>)}
          {!visibleCountries.length&&<small>No matching countries.</small>}
        </div>}
      </div>)}
      {field('Service', <div className="lx-search-select">
        <input type="search" role="combobox" aria-expanded={serviceDropdownOpen} aria-controls="lx-service-options" value={serviceSearch || serviceOptions.find(item=>item.id===service)?.name || ''} onFocus={()=>{setServiceSearch('');setServiceDropdownOpen(true);}} onChange={e=>{setServiceSearch(e.target.value);setServiceDropdownOpen(true);}} placeholder="Search service..." aria-label="Search service" autoComplete="off" />
        {serviceDropdownOpen && <div id="lx-service-options" className="lx-search-options" role="listbox">
          {visibleServices.map(item=><button type="button" role="option" aria-selected={service===item.id} key={item.id} disabled={selectedNumberServerId==='logifyx:1'&&(!Number.isFinite(item.price)||Number(item.price)<=0)} onMouseDown={event=>event.preventDefault()} onClick={()=>{setService(item.id);setServiceSearch('');setServiceDropdownOpen(false);setAvailabilityResult(null);}}><span>{popularServices.some(name=>name.toLowerCase()===item.name.toLowerCase()||(name==='Gmail'&&/google/i.test(item.name)))?'★ ':''}{serviceIcon(item.name)} {item.name}</span><strong>{item.price&&item.price>0?'₦'+Number(item.price).toLocaleString('en-NG'):'Price unavailable'}</strong></button>)}
          {!catalogueLoading && !catalogueError && !visibleServices.length&&<small>No matching services.</small>}
        </div>}
      </div>)}
      {catalogueLoading && <small className="lx-catalogue-loading">Loading LogifyX services…</small>}
      {catalogueError && <div className="lx-catalogue-error" role="status" style={{whiteSpace:'normal',overflowWrap:'anywhere',wordBreak:'break-word',maxWidth:'100%',minWidth:0,display:'grid',gap:8,lineHeight:1.5}}><span>{catalogueError}</span><button type="button" onClick={()=>{setCatalogueError('');setCatalogueRetry(value=>value+1);}} style={{justifySelf:'start',border:'1px solid #cbd5e1',borderRadius:8,background:'#fff',color:'#102746',padding:'8px 12px',fontWeight:800}}>Retry</button></div>}
      <button className="lx-panel-primary" type="submit" disabled={availabilityBusy || !country || !service || !serviceOptions.length} style={{position:'relative',zIndex:2,touchAction:'manipulation'}}>
        {availabilityBusy ? 'Checking…' : 'Check availability'} {!availabilityBusy && <ArrowRight size={16}/>}
      </button>
      {availabilityError && <p className="lx-catalogue-error" role="alert">{availabilityError}</p>}
      {availabilityResult && (availabilityResult.available ? <section className="lx-number-result" role="status">
        <b>✅ Available — {availabilityResult.count==null?'Service listed — stock confirmed at purchase':availabilityResult.count+' numbers in stock'}</b>
        {(availabilityResult.servers || []).map((server:any)=>{const unavailableServer = server.available === false || server.enabled === false; const selected = !unavailableServer && selectedNumberServerId === server.id; return <button key={server.id} type="button" aria-label={server.name} aria-pressed={selected} disabled={unavailableServer} onClick={()=>setSelectedNumberServerId(server.id)} style={{display:'block',textAlign:'left',width:'100%',border:'2px solid '+(selected?'#b8893c':unavailableServer?'#d8dee8':'#dce5ef'),borderRadius:12,padding:13,marginTop:10,background:unavailableServer?'#f1f3f6':selected?'#fff8e9':'#f8fafc',boxShadow:selected?'0 0 0 2px rgba(184,137,60,.14)':'none',opacity:unavailableServer?0.9:1,cursor:unavailableServer?'not-allowed':'pointer',color:'inherit'}}>
          <b>{unavailableServer ? 'Server 2' : 'Server 1'} {selected && <span style={{float:'right',color:'#16804a'}}>✓ Selected</span>}</b>
          {unavailableServer ? <><strong style={{display:'block',fontSize:14,margin:'7px 0',color:'#64748b'}}>Unavailable</strong></> : <><strong style={{display:'block',fontSize:21,margin:'7px 0'}}>₦{Number(server.price || availabilityResult.price || 0).toLocaleString('en-NG')}</strong><small>{server.stock==null?'Stock confirmed when you buy':'✅ In stock ('+server.stock+' left)'} · Delivery: {server.speed || 'Instant'}</small><small style={{display:'block',marginTop:4}}>Price includes LogifyX service pricing.</small></>}
        </button>;})}
        
        <button type="button" className="lx-panel-primary" onClick={()=>void buyNumber()} disabled={numberPurchaseBusy || !availabilityResult.servers?.some((server:any)=>server.serverId===(selectedNumberServerId==='logifyx:2'?2:1)&&server.available!==false)}>{numberPurchaseBusy ? 'Placing order…' : !isLoggedIn ? 'Sign in to buy' : 'Buy Now — ₦' + Number((availabilityResult.servers || []).find((server:any)=>server.serverId===1)?.price ?? availabilityResult.price ?? 0).toLocaleString('en-NG')}</button><button type="button" onClick={()=>{setAvailabilityResult(null);setNumberPurchaseError('');setNumberPurchaseResult(null);setSelectedNumberServerId('logifyx:1');}} disabled={numberPurchaseBusy} style={{marginTop:8,width:'100%',padding:'11px 14px',border:'1px solid #cbd5e1',borderRadius:10,background:'#fff',color:'#263b55',fontWeight:800}}>Cancel / Back</button>
        {numberPurchaseError && <p className="lx-catalogue-error" role="alert">{numberPurchaseError}</p>}
        {numberPurchaseResult && <div className="lx-number-purchase" role="status"><b>Number order: {numberPurchaseResult.status || 'waiting_for_code'}</b>{numberPurchaseResult.number && <><strong>{numberPurchaseResult.number}</strong><button type="button" onClick={()=>void copyActivationNumber()} style={{marginTop:6}}>{numberCopyMessage || 'Copy number'}</button></> }<small>{numberPurchaseResult.country} · {numberPurchaseResult.service} · ₦{Number(numberPurchaseResult.priceNaira || availabilityResult.price || 0).toLocaleString('en-NG')}</small>{numberPurchaseResult.code ? <><strong>SMS code: {numberPurchaseResult.code}</strong><b>Activation complete</b></> : <><b style={{display:'block',marginTop:8}}>Waiting for SMS…</b><small>Your activation is checked automatically. You can also check manually.</small><button type="button" onClick={()=>void checkNumberCode()} disabled={numberCodeBusy}>{numberCodeBusy ? 'Checking SMS…' : 'Check SMS code'}</button>{!/^(completed|cancelled|canceled|expired|refunded|failed|cancel_pending)$/i.test(String(numberPurchaseResult.status||''))&&<button type="button" onClick={()=>void cancelNumberActivation()} disabled={numberCancelBusy} style={{marginTop:7,border:'1px solid #b42318',borderRadius:8,background:'#fff',color:'#a32121',fontWeight:800,padding:'9px 12px'}}>{numberCancelBusy?'Submitting cancellation…':'Cancel number'}</button>}</>}{numberCancelMessage&&<small role="status" style={{display:'block',marginTop:7,color:'#8a5a16'}}>{numberCancelMessage}</small>}</div>}
      </section> : <section className="lx-number-result" role="status">
        {availabilityResult.reason === 'PRICING_UNAVAILABLE' ? <><b>Server 2 pricing unavailable</b><small>{availabilityResult.message}</small></> : availabilityResult.reason === 'NO_STOCK' ? <><b>❌ No {availabilityResult.country || countryOptions.find(item=>item.id===country)?.name || 'selected country'} {availabilityResult.service || serviceOptions.find(item=>item.id===service)?.name || 'service'} numbers available right now.</b><small>Try one of the countries below that currently has stock.</small></> :
         availabilityResult.reason === 'LOW_BALANCE' ? <><b>⚠️ This service is temporarily unavailable.</b><small>Please try another server or try again later.</small></> :
         <><b>⚠️ {availabilityResult.reason === 'PRICE_CHANGED' ? 'Price updated' : 'Service temporarily unavailable'}</b><small>{availabilityResult.message || customerServiceError}</small></>}
        
        {!!availabilityResult.alternatives?.length && <div style={{display:'grid',gap:8,marginTop:10}}><b>Suggested countries with stock</b>{availabilityResult.alternatives.slice(0,3).map((item:any)=><button type="button" key={item.id} onClick={()=>{setCountry(item.id);setAvailabilityResult(null);}} style={{textAlign:'left',padding:10,borderRadius:9,border:'1px solid #dce5ef',background:'#fff'}}>🌍 {item.name} · {item.stock} in stock {item.price ? '· ₦'+Number(item.price).toLocaleString('en-NG') : ''}</button>)}</div>}
         <button type="button" onClick={()=>void checkAvailability()} disabled={availabilityBusy} style={{justifySelf:'start',border:'1px solid #cbd5e1',borderRadius:8,background:'#fff',color:'#102746',padding:'8px 12px',fontWeight:800}}>Retry</button>
      </section>)}
    </form>;
  } else if (title === 'Boost Socials') {
    form = <form className="lx-service-form" onSubmit={async event => { event.preventDefault(); if (!selectedBoostService || !target.trim() || !quantityValid) { setCatalogueError('Select an available service, enter a valid public link and choose a quantity within the service limits.'); return; } setBoostQuoteBusy(true); setBoostQuote(null); setCatalogueError(''); setBoostPurchaseError(''); try { const { data } = await api.get('/api/xclusiveplugs/boost-quote?serviceId=' + encodeURIComponent(selectedBoostService.id) + '&quantity=' + encodeURIComponent(String(quantityValue))); setBoostQuote({serviceId:selectedBoostService.id,quantity:quantityValue,amountNaira:Number(data.amountNaira)}); setBoostContinueReady(true); } catch (error) { setBoostContinueReady(false); setCatalogueError(describeServiceError(error)); } finally { setBoostQuoteBusy(false); } }}>
      {field('Platform', <select value={platform} onChange={e=>setPlatform(e.target.value)}>{platforms.map(item=><option key={item} value={item}>{item}</option>)}</select>)}
      {field('Promotion type', <select value={action} onChange={e=>setAction(e.target.value)}>{['Followers','Likes','Views','Comments','Shares','Subscribers'].map(item=><option key={item} value={item}>{item}</option>)}</select>)}
      {field('Public post or profile link', <input value={target} onChange={e => setTarget(e.target.value)} placeholder="https://..." />)}
      {field('Boost category', <select value={boostCategory} onChange={e => { setBoostCategory(e.target.value); setBoostServices([]); setService(''); setBoostContinueReady(false); setCatalogueError(''); }}>{availableBoostCategories.map(item => <option key={item} value={item}>{item}</option>)}</select>)}
      {field('Available service', <select value={service} onChange={e => { setService(e.target.value); setBoostContinueReady(false); setBoostQuote(null); setBoostPurchaseResult(null); setBoostPurchaseError(''); setCatalogueError(''); }} disabled={catalogueLoading || !boostServices.length}><option value="">{catalogueLoading ? 'Loading services…' : catalogueError ? 'Service list unavailable — retry' : boostServices.length ? 'Select an available service' : 'No services in this category'}</option>{boostServices.map(item => <option key={item.id} value={item.id}>{item.name} · ₦{(Number(item.ratePerThousand||0)*(1+Number(item.marginPercent??35)/100)).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2})} per 1,000 · min {item.min || 1} · max {item.max || '—'}</option>)}</select>)}
      {field('Quantity', <input type="number" min={selectedBoostService?.min || 1} max={selectedBoostService?.max || undefined} value={quantity} onChange={e => { setQuantity(e.target.value); setBoostContinueReady(false); setBoostQuote(null); setBoostPurchaseResult(null); setBoostPurchaseError(''); }} />)}
      {selectedBoostService && quantityValid && <section className="lx-number-result" aria-live="polite" style={{border:'1px solid #e7c878',background:'#fffaf0',marginTop:2}}>
        <small style={{color:'#8a6729',fontWeight:800,letterSpacing:'.06em'}}>CURRENT LOGIFYX PRICE</small>
        <strong style={{display:'block',fontSize:26,color:'#102746',margin:'5px 0'}}>{boostQuote?.serviceId===selectedBoostService.id&&boostQuote.quantity===quantityValue?'₦'+boostQuote.amountNaira.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}):boostQuoteBusy ? 'Calculating price…' : '₦'+boostRetailTotal(selectedBoostService,quantityValue).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong>
        <small>{quantityValue.toLocaleString('en-NG')} units = {boostQuote?.serviceId===selectedBoostService.id&&boostQuote.quantity===quantityValue?'₦'+boostQuote.amountNaira.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}):'₦'+boostRetailTotal(selectedBoostService,quantityValue).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2})} — Total to pay</small>
      </section>}
      {catalogueLoading && <small className="lx-catalogue-loading">Loading live services…</small>}
      {catalogueError && <div className="lx-catalogue-error" role="status" style={{display:'grid',gap:8}}><span>{catalogueError}</span><button type="button" onClick={()=>{setCatalogueError('');setCatalogueRetry(value=>value+1);}} style={{justifySelf:'start',border:'1px solid #cbd5e1',borderRadius:8,background:'#fff',color:'#102746',padding:'8px 12px',fontWeight:800}}>Retry catalogue</button></div>}
      {selectedBoostService && <small className="lx-boost-service-price">Selected: {selectedBoostService.name}</small>}
      <button className="lx-panel-primary" type="submit" disabled={catalogueLoading || boostQuoteBusy || !selectedBoostService || !quantityValid}>{boostQuoteBusy?'Confirming price…':'Continue'} {!boostQuoteBusy&&<ArrowRight size={16}/>}</button>
      {boostContinueReady && selectedBoostService && <div className="lx-number-result" role="status">
        <b>Order summary</b>
        <small>{selectedBoostService.name} · Quantity {quantityValue}</small>
        <strong>LogifyX total: {boostQuote?.serviceId===selectedBoostService.id&&boostQuote.quantity===quantityValue?'₦'+boostQuote.amountNaira.toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}):'Price needs refreshing'}</strong>
        <small>This price is calculated securely using current LogifyX pricing settings. It is checked again at checkout.</small>
        <button type="button" className="lx-panel-primary" onClick={() => void buyBoost(selectedBoostService, target.trim(), quantityValue)} disabled={boostPurchaseBusy || !!boostPurchaseResult || boostQuote?.serviceId!==selectedBoostService.id || boostQuote?.quantity!==quantityValue}>{boostPurchaseBusy ? 'Placing order…' : !isLoggedIn ? 'Sign in to buy' : 'Buy Now'}</button>
        {boostPurchaseError && <p className="lx-catalogue-error" role="alert">{boostPurchaseError}</p>}
        {boostPurchaseResult && <div><b>Order: {boostPurchaseResult.status || 'pending'}</b><small>Your order has been submitted. Check your account order history for updates.</small></div>}
      </div>}
    </form>;
  } else if (title === 'Telegram Stars') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Recipient Telegram username', <input value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="@username" />)}
      {field('Stars package', select(quantity, setQuantity, ['50', '100', '250', '500', '1000', '2500']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Continue <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'eSIM') {
    const destinations = ['All destinations', ...Array.from(new Set(esimPlans.map(item => item.destination))).sort()];
    const visibleEsimPlans = esimPlans.filter(item => esimDestination === 'All destinations' || item.destination === esimDestination);
    form = <div className="lx-service-form">
      {field('Destination / country', <select value={esimDestination} onChange={e => setEsimDestination(e.target.value)}><option value="All destinations">All destinations</option>{destinations.slice(1).map(item => <option key={item} value={item}>{item}</option>)}</select>)}
      {esimLoading && <small className="lx-catalogue-loading">Loading live eSIM destinations and packages…</small>}
      {esimError && <p className="lx-catalogue-error" role="status">{esimError}</p>}
      {!esimLoading && !esimError && !esimPlans.length && <div className="lx-provider-status"><ShieldCheck size={18}/><span><b>eSIM catalogue is not available yet</b><small>The secure supplier connection is in place. The live plan list will appear once the production deployment has the provider credentials.</small></span></div>}
      {!!visibleEsimPlans.length && <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,240px),1fr))',gap:12}}>
        {visibleEsimPlans.map(item => <article key={item.id} style={{border:'1px solid #e4e9f0',borderRadius:14,padding:16,background:'#fff',display:'flex',flexDirection:'column',gap:8}}>
          <small style={{color:'#a77b32',fontWeight:800,letterSpacing:'.08em'}}>{item.destination}</small>
          <h3 style={{margin:0,color:'#102746',fontSize:17}}>{item.name}</h3>
          <div style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:13,color:'#53647a'}}><span>Data</span><b>{item.data}</b></div>
          <div style={{display:'flex',justifyContent:'space-between',gap:8,fontSize:13,color:'#53647a'}}><span>Validity</span><b>{item.validity}</b></div>
          <div style={{marginTop:4,padding:10,borderRadius:9,background:'#fff7e8',color:'#75551e',fontSize:14,lineHeight:1.5}}><b>{item.priceNgn && Number.isFinite(item.priceNgn) ? '₦'+Math.round(item.priceNgn).toLocaleString('en-NG') : 'Naira price temporarily unavailable'}</b>{!item.priceNgn && <><br/><small>Pricing will appear when a valid live USD/NGN rate is available.</small></>}</div>
          <button type="button" disabled={esimCheckoutBusy || item.priceNgn == null} onClick={async()=>{if(!isLoggedIn){onRequireLogin();return;}setEsimCheckoutBusy(true);setEsimCheckoutError('');setEsimCheckout(null);try{const {data:payload}=await api.post('/api/esimtrade/payment-intent',{slug:item.slug});setEsimCheckout({reference:payload.reference,amount:Number(payload.amount),bank:LOGIFYX_OPAY_ACCOUNT});setEsimTransferReference('');setEsimTransferSubmitted(false);}catch(error){setEsimCheckoutError(describeServiceError(error));}finally{setEsimCheckoutBusy(false);}}} style={{minHeight:42,border:0,borderRadius:9,background:item.priceNgn!=null?'linear-gradient(100deg,#ffdc71,#edb32f)':'#e7eaf0',color:'#102746',fontWeight:800,cursor:item.priceNgn!=null?'pointer':'not-allowed'}}>{esimCheckoutBusy?'Preparing OPay details…':!isLoggedIn?'Sign in to buy':'Continue with OPay'}</button>
        </article>)}
      </div>}
      {esimCheckoutError&&<p className="lx-catalogue-error" role="alert">{esimCheckoutError}</p>}
      {esimCheckout&&<section style={{border:'1px solid #e7c878',borderRadius:14,padding:16,background:'#fffaf0',display:'grid',gap:9}}><b style={{color:'#102746'}}>OPay transfer details</b><strong style={{fontSize:26,color:'#102746'}}>₦{esimCheckout.amount.toLocaleString('en-NG')}</strong><span>Bank: {esimCheckout.bank.bankName}</span><span>Account name: {esimCheckout.bank.accountName}</span><span>Account number: {esimCheckout.bank.accountNumber}</span><span>Payment reference: <b>{esimCheckout.reference}</b></span><small style={{color:'#74551f',lineHeight:1.5}}>Transfer the exact amount. Your eSIM is not ordered until LogifyX independently verifies the payment.</small>{esimTransferSubmitted?<p role='status' style={{margin:0,color:'#176b43',fontWeight:800}}>Transfer reference submitted. Awaiting payment verification.</p>:<form onSubmit={async event=>{event.preventDefault();setEsimTransferBusy(true);setEsimCheckoutError('');try{const {data}=await api.post('/api/esimtrade/submit-transfer',{reference:esimCheckout.reference,transferReference:esimTransferReference});setEsimTransferSubmitted(true);setEsimCheckoutError(data.message||'Transfer reference submitted for verification.');}catch(error){setEsimCheckoutError(describeServiceError(error));}finally{setEsimTransferBusy(false);}}} style={{display:'grid',gap:8}}><label style={{fontSize:13,fontWeight:700,color:'#102746'}}>OPay transfer reference<input required minLength={4} maxLength={100} value={esimTransferReference} onChange={event=>setEsimTransferReference(event.target.value)} placeholder='Enter the reference on your receipt' style={{display:'block',width:'100%',marginTop:6,padding:12,border:'1px solid #d8dee8',borderRadius:8}}/></label><button type='submit' disabled={esimTransferBusy||!esimTransferReference.trim()} style={{minHeight:42,border:0,borderRadius:9,background:'#102746',color:'#fff',fontWeight:800}}>{esimTransferBusy?'Submitting…':'I have made the transfer'}</button></form>}</section>}
    </div>;
  } else if (title === 'Rentals') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Country', select(country, setCountry, fallbackCountries))}
      {field('Service', select(service, setService, fallbackServices))}
      {field('Rental duration', select(duration, setDuration, ['1 day', '3 days', '7 days', '14 days', '30 days']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Find rental numbers <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Proxies') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Proxy type', select(proxyType, setProxyType, ['Residential', 'Datacenter', 'Mobile', 'ISP']))}
      {field('Location', select(country, setCountry, fallbackCountries))}
      {field('Plan duration', select(duration, setDuration, ['7 days', '30 days', '90 days']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Browse proxy plans <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Social Logs') {
    const priority = ['TEXTING APPS','REAL TIKTOK','TIKTOK ACCOUNTS','VPN','FACEBOOK ACCOUNTS','INSTAGRAM ACCOUNTS','TELEGRAM ACCOUNTS'];
    const named = logsCategories.map(item => item.name);
    const canonical = priority.filter(name => named.some(value => value.trim().toUpperCase() === name));
    const extras = named.filter(name => !priority.includes(name.trim().toUpperCase())).sort((a,b)=>a.localeCompare(b));
    const categories = ['All services', ...canonical, ...extras];
    const matchesSearch = (value:string) => value.toLowerCase().includes(logsSearch.trim().toLowerCase());
    const visibleCategories = categories.filter(category => matchesSearch(category));
    const visibleProducts = logsProducts.filter(product => (logsCategory === 'All services' || product.category === logsCategory) && (!logsSearch.trim() || matchesSearch(product.name) || matchesSearch(product.category)));
    const categoryIcon = (category:string, active:boolean) => {
      const name=category.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
      const neutral=active?'#fff':'#263445';
      const brandIcon=(slug:string,color:string,label:string) => <span style={{display:'inline-grid',placeItems:'center',filter:active?'grayscale(1) brightness(0) invert(1)':'none'}}>{socialLogo({slug,color:'#'+color,label},32)}</span>;
      if(name==='ALL SERVICES'||name==='OTHER APPS'||name==='OTHER APP') return <Grid2X2 size={22} color={neutral} strokeWidth={2.4}/>;
      if(/CLIPROXY|711 PROXY|9 PROXY|PROXY/.test(name)) return <Globe size={27} color={active?'#fff':'#1877F2'} strokeWidth={2.3}/>;
      if(/DATING FACEBOOK/.test(name)) return <span style={{display:'inline-flex',alignItems:'center',gap:1,color:active?'#fff':'#1877F2'}}>{brandIcon('facebook','1877F2','f')}<Heart size={13} fill={active?'#fff':'#E4405F'} color={active?'#fff':'#E4405F'}/></span>;
      if(/APPLE|ICLOUD/.test(name)) return brandIcon('apple','000000','A');
      if(/DISCORD/.test(name)) return brandIcon('discord','5865F2','D');
      if(/LINKEDIN/.test(name)) return brandIcon('linkedin','0A66C2','in');
      if(/MAIL|GMAIL|EMAIL|OUTLOOK/.test(name)) return <Mail size={27} color={active?'#fff':'#D14A38'} strokeWidth={2.2}/>;
      if(/REDDIT/.test(name)) return brandIcon('reddit','FF4500','r');
      if(/(^| )X( |$)|TWITTER/.test(name)) return brandIcon('x','000000','X');
      if(/TIKTOK/.test(name)) return brandIcon('tiktok','000000','♪');
      if(/FACEBOOK/.test(name)) return brandIcon('facebook','1877F2','f');
      if(/INSTAGRAM/.test(name)) return brandIcon('instagram','E4405F','IG');
      if(/TELEGRAM/.test(name)) return brandIcon('telegram','229ED9','TG');
      if(/YOUTUBE/.test(name)) return brandIcon('youtube','FF0000','▶');
      if(/WHATSAPP/.test(name)) return brandIcon('whatsapp','25D366','WA');
      if(/SNAPCHAT/.test(name)) return brandIcon('snapchat','FFFC00','S');
      if(/PINTEREST/.test(name)) return brandIcon('pinterest','E60023','P');
      if(/THREADS/.test(name)) return brandIcon('threads','000000','@');
      if(/SPOTIFY/.test(name)) return brandIcon('spotify','1DB954','S');
      if(/VPN|SECURITY|SHIELD/.test(name)) return <Shield size={28} color={active?'#fff':'#1877F2'} strokeWidth={2.3}/>;
      if(/TEXT|MESSAG|CHAT|SMS/.test(name)) return <MessageCircle size={26} color={active?'#fff':'#1877F2'} strokeWidth={2.4}/>;
      if(/GOOGLE/.test(name)) return brandIcon('google','4285F4','G');
      return <Globe size={26} color={active?'#fff':'#64748b'} strokeWidth={2.2}/>;
    };
    form = <div style={{display:'grid',gap:12,background:'#F2F2F2',padding:12,borderRadius:18,minWidth:0,width:'100%',boxSizing:'border-box'}}>
      <div style={{display:'flex',alignItems:'center',gap:9,minWidth:0}}>
        <button type="button" aria-label="Back" onClick={onClose} style={{border:0,background:'transparent',padding:'4px 2px',display:'grid',placeItems:'center',color:'#111',cursor:'pointer'}}><ChevronRight size={22} style={{transform:'rotate(180deg)'}}/></button>
        <h2 style={{margin:0,fontSize:22,lineHeight:1.2,fontWeight:850,color:'#111',letterSpacing:'-.02em'}}>Social Logs</h2>
      </div>
      <label style={{height:48,display:'flex',alignItems:'center',gap:10,background:'#e7e7e7',borderRadius:14,padding:'0 14px',boxSizing:'border-box',minWidth:0}}>
        <Search size={19} color="#777" />
        <input type="search" value={logsSearch} onChange={event=>setLogsSearch(event.target.value)} placeholder="Search services..." aria-label="Search services" style={{border:0,outline:0,background:'transparent',width:'100%',minWidth:0,fontSize:15,color:'#111'}}/>
      </label>
      {catalogueLoading&&<div className="lx-catalogue-loading">Loading categories and listings…</div>}
      {catalogueError&&<div className="lx-catalogue-error" role="status" style={{display:'grid',gap:8}}><span>{catalogueError}</span><button type="button" onClick={()=>{setCatalogueError('');setCatalogueRetry(value=>value+1);}} style={{justifySelf:'start',border:'1px solid #cbd5e1',borderRadius:8,background:'#fff',color:'#102746',padding:'8px 12px',fontWeight:800}}>Retry</button></div>}
      <div aria-label="Social Logs categories" style={{display:'grid',gridTemplateColumns:'minmax(0,1fr)',gap:8,width:'100%',minWidth:0}}>
        {visibleCategories.map(category=>{
          const active=logsCategory===category;
          return <button key={category} type="button" aria-pressed={active} onClick={()=>setLogsCategory(category)} style={{display:'grid',gridTemplateColumns:'36px minmax(0,1fr) 20px',alignItems:'center',gap:12,width:'100%',minHeight:62,padding:'10px 13px',border:0,borderRadius:16,background:active?'#111':'#fff',color:active?'#fff':'#111',textAlign:'left',boxSizing:'border-box',cursor:'pointer',boxShadow:'0 1px 3px rgba(0,0,0,.035)'}}>
            <span style={{width:36,height:36,borderRadius:10,display:'grid',placeItems:'center',background:active?'#333':'#f0f0f0',color:active?'#fff':'#263445'}}>{categoryIcon(category,active)}</span>
            <span style={{fontSize:14,fontWeight:850,letterSpacing:'.015em',overflowWrap:'anywhere'}}>{category==='All services'?'All services':category.toUpperCase()}</span>
            <ChevronRight size={19} color={active?'#fff':'#858585'}/>
          </button>;
        })}
        {!visibleCategories.length&&!catalogueLoading&&!catalogueError&&<small style={{padding:12,color:'#68778b'}}>No matching categories.</small>}
      </div>
      {!catalogueLoading&&logsProducts.length>0&&<div style={{display:'grid',gap:10,marginTop:5}}>
        <h3 style={{margin:'5px 0 0',fontSize:16,color:'#111'}}>{logsCategory==='All services'?'Available listings':logsCategory}</h3>
        {visibleProducts.map(product=><article key={product.id} style={{border:'1px solid #e4e9f0',borderRadius:14,padding:15,background:'#fff',display:'flex',flexDirection:'column',minWidth:0}}>
          <div aria-hidden="true" style={{width:48,height:48,borderRadius:13,background:'#f1f3f6',display:'grid',placeItems:'center',marginBottom:10}}>{socialProductIcon(product.name,product.category,product.image)}</div>
          <small style={{color:'#a77b32',fontWeight:800,letterSpacing:'.08em'}}>{product.category}</small>
          <h4 style={{margin:'8px 0',color:'#102746',fontSize:15,flex:1,overflowWrap:'anywhere'}}>{product.name}</h4>
          <strong style={{display:'block',fontSize:20,color:'#102746',marginBottom:7}}>{product.price>0?'₦'+product.price.toLocaleString('en-NG'):'Price unavailable'}</strong>
          <small style={{color:'#68778b',marginBottom:12}}>Availability: {product.stock}</small>
          <div style={{display:'grid',gridTemplateColumns:'1fr',gap:8}}>
            <button type="button" onClick={()=>{setSelectedLogsProduct(product);setLogsPurchaseMessage('');}} style={{minHeight:42,border:'1px solid #102746',borderRadius:9,background:'#fff',color:'#102746',fontWeight:800,cursor:'pointer'}}>View product</button>
            <button type="button" disabled={!product.purchasable} onClick={()=>{setSelectedLogsProduct(product);setLogsPurchaseMessage('');}} style={{minHeight:42,border:0,borderRadius:9,background:product.purchasable?'linear-gradient(100deg,#ffdc71,#edb32f)':'#e7eaf0',color:'#102746',fontWeight:900,cursor:product.purchasable?'pointer':'not-allowed'}}>{product.purchasable?'Purchase with wallet':'Unavailable for purchase'}</button>
          </div>
        </article>)}
        {!visibleProducts.length&&<p style={{margin:0,padding:14,color:'#68778b',background:'#fff',borderRadius:12}}>No listings match this category or search.</p>}
      </div>}
      {!catalogueLoading&&!logsProducts.length&&!catalogueError&&<div className="lx-provider-status"><ShieldCheck size={18}/><span><b>No eligible listings are currently available</b><small>Refresh later or contact support if you believe a service should be listed.</small></span></div>}
      {selectedLogsProduct&&<div role="dialog" aria-modal="true" aria-label="Social Logs product details" style={{position:'fixed',inset:0,zIndex:1300,background:'rgba(5,18,38,.62)',display:'grid',placeItems:'center',padding:18}} onClick={()=>setSelectedLogsProduct(null)}><section onClick={event=>event.stopPropagation()} style={{width:'min(440px,100%)',maxHeight:'85vh',overflowY:'auto',background:'#fff',borderRadius:18,padding:22,boxShadow:'0 20px 60px rgba(0,0,0,.25)'}}><button type="button" onClick={()=>setSelectedLogsProduct(null)} aria-label="Close product details" style={{float:'right',border:0,background:'transparent',fontSize:24,cursor:'pointer'}}>×</button><small style={{color:'#a77b32',fontWeight:800,letterSpacing:'.1em'}}>{selectedLogsProduct.category}</small><h3 style={{color:'#102746',fontSize:21,margin:'10px 0'}}>{selectedLogsProduct.name}</h3><p style={{color:'#65748a',lineHeight:1.65,fontSize:14}}>{selectedLogsProduct.description||'Supplier product details and current availability.'}</p><strong style={{display:'block',fontSize:25,color:'#102746',margin:'16px 0 6px'}}>{selectedLogsProduct.price>0?'₦'+selectedLogsProduct.price.toLocaleString('en-NG'):'Price unavailable'}</strong><small style={{color:'#68778b'}}>Available stock: {selectedLogsProduct.stock}</small>{logsPurchaseMessage&&<p role="status" style={{padding:12,borderRadius:10,background:'#f1f5f9',color:'#263b55',fontSize:13,lineHeight:1.5}}>{logsPurchaseMessage}</p>}<button type="button" disabled={logsPurchaseBusy||!selectedLogsProduct.purchasable} onClick={async()=>{if(!isLoggedIn){onRequireLogin();return;}if(!onPurchaseLogs)return;setLogsPurchaseBusy(true);setLogsPurchaseMessage('');try{const message=await onPurchaseLogs(selectedLogsProduct);setLogsPurchaseMessage(message||'Purchase request submitted. Check your order history for the latest status.');}catch(error){setLogsPurchaseMessage(describeServiceError(error));}finally{setLogsPurchaseBusy(false);}}} style={{width:'100%',minHeight:48,marginTop:18,border:0,borderRadius:10,background:'#102746',color:'#fff',fontWeight:900,cursor:'pointer',opacity:(logsPurchaseBusy||!selectedLogsProduct.purchasable)?0.6:1}}>{logsPurchaseBusy?'Processing securely…':!selectedLogsProduct.purchasable?'Unavailable for purchase':!isLoggedIn?'Sign in to purchase':'Purchase with wallet'}</button></section></div>}
    </div>;
  } else if (title === 'Number History') {
    form = <NumberHistory isLoggedIn={isLoggedIn} onRequireLogin={onRequireLogin}/>;
  } else if (title === 'Order History' || title === 'Account History') {
    form = <div className="lx-history-gate"><p>Sign in to view your {title.toLowerCase()} securely in your LogifyX dashboard.</p><button className="lx-panel-primary" onClick={onRequireLogin}>Sign in to continue <ArrowRight size={16}/></button></div>;
  } else if (title === 'Support' || title === 'Ask Questions') {
    form = <div className="lx-history-gate"><p>Our support team can help with services, payments and orders.</p><button className="lx-panel-primary" onClick={() => onSupport()}>Continue to support <ArrowRight size={16}/></button></div>;
  } else if (['Website Design', 'Online Store Setup', 'Business Verification'].includes(title)) {
    const serviceTypes: Record<string, { group: string; items: string[] }[]> = {
      'Website Design': [
        { group: 'Business Websites', items: ['Salon / Barbing Shop website', 'Restaurant / Food vendor website with menu + WhatsApp order', 'Fashion Designer / Boutique website', 'Real Estate / Land seller website', 'Church / Mosque website', 'School website (with admission form)', 'Hotel / Shortlet website with booking form', 'Pharmacy / Hospital website', 'Logistics / Delivery company website', 'Photographer / Videographer portfolio'] },
        { group: 'Personal / Brand Websites', items: ['Personal Portfolio (for influencer, artist, DJ, model)', 'CV / Resume website', 'Link-in-Bio website (better than Linktree)', 'Wedding website (RSVP + photos)', 'Birthday / Event website'] },
        { group: 'Landing Pages', items: ['Product launch page (one product, one Buy button)', 'WhatsApp landing page (for vendors to get WhatsApp orders)', 'Course / Class registration page', 'Event ticket page', 'Coming Soon page'] },
        { group: 'Booking / Form Websites', items: ['Appointment booking (salon, barber, clinic, makeup artist)', 'Consultation booking (lawyer, designer, coach)', 'Application form website (school, job, visa agent)'] },
      ],
      'Online Store Setup': [
        { group: 'Online Stores', items: ['Instagram vendor store (clothes, hair, shoes, skincare)', 'Food / Cake / Snacks store', 'Phone accessories store', 'Perfume / Cosmetics store', 'Supermarket / Grocery mini-store', 'Digital products store (ebooks, courses, templates)'] },
      ],
      'Business Verification': [
        { group: 'Business Verification', items: ['CAC Business Registration Check', 'Business Identity Verification', 'Social Media Verified Badge Assistance', 'Business Profile Verification'] },
      ],
    };
    const groups = serviceTypes[title] || [];
    form = <div className="lx-history-gate" style={{display:'grid',gap:14}}>
      <p>{detail}</p>
      <label style={{display:'grid',gap:8,textAlign:'left',fontWeight:800,color:'#102746'}}>
        Select the type of service you need
        <select value={selectedCustomServiceType} onChange={event => setSelectedCustomServiceType(event.target.value)} style={{width:'100%',minHeight:48,padding:'12px 14px',border:'1px solid #d8dee8',borderRadius:10,background:'#fff',color:'#102746'}}>
          <option value="" disabled>Choose a service type</option>
          {groups.map(group => <optgroup key={group.group} label={group.group}>{group.items.map(item => <option key={item} value={item}>{item}</option>)}</optgroup>)}
        </select>
      </label>
      <p>Our team will discuss your requirements, confirm availability and provide an approved Naira quotation before you place an order.</p>
      <button className="lx-panel-primary" disabled={!selectedCustomServiceType} onClick={() => onSupport(selectedCustomServiceType)}>Discuss this service with LogifyX <ArrowRight size={16}/></button>
    </div>;
  } else {
    form = <div className="lx-history-gate"><p>{detail}</p></div>;
  }

  return <div className={isPage ? 'lx-social-logs-page' : 'drawer-backdrop lx-panel-backdrop'} role="presentation" onClick={isPage ? undefined : onClose} style={isPage ? { position: 'fixed', inset: 0, zIndex: 1100, overflowY: 'auto', background: '#f5f7fb', padding: '24px clamp(14px, 4vw, 48px)' } : undefined}>
    <section className="lx-service-panel lx-service-panel-expanded" role="dialog" aria-modal={!isPage} aria-labelledby="lx-service-title" onClick={event => event.stopPropagation()} style={isPage ? { width: 'min(1120px, 100%)', maxWidth: '1120px', minHeight: 'calc(100vh - 48px)', margin: '0 auto', borderRadius: 20, boxShadow: '0 12px 40px rgba(15,35,60,.10)' } : undefined}>
      <button className="lx-panel-close" type="button" onClick={onClose} aria-label="Close panel"><X size={20}/></button>
      <span className="lx-panel-eyebrow">LOGIFYX SERVICE</span><h2 id="lx-service-title">{title}</h2><p>{detail}</p>
      {form}
    </section>
  </div>;
}
