import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';

type Props = {
  title: string;
  detail: string;
  onClose: () => void;
  onRequireLogin: () => void;
  onSupport: () => void;
  isPage?: boolean;
};

type ProviderOption = { id: string; name: string; price?: number; available?: number; ratePerThousand?: number; min?: number; max?: number };
const fallbackCountries = ['Nigeria', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'India', 'Indonesia', 'Brazil', 'South Africa'];
const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Telegram'];
const fallbackServices = ['WhatsApp', 'Telegram', 'Instagram', 'Facebook', 'Google', 'Other'];

export default function ServicePanel({ title, detail, onClose, onRequireLogin, onSupport, isPage = false }: Props) {
  const [country, setCountry] = useState('United States');
  const [service, setService] = useState('WhatsApp');
  const [platform, setPlatform] = useState('Instagram');
  const [action, setAction] = useState('Followers');
  const [target, setTarget] = useState('');
  const [quantity, setQuantity] = useState('100');
  const [duration, setDuration] = useState('7 days');
  const [proxyType, setProxyType] = useState('Residential');
  const [plan, setPlan] = useState('1 GB');
  const [recipient, setRecipient] = useState('');
  const [providerCountries, setProviderCountries] = useState<ProviderOption[]>([]);
  const [providerServices, setProviderServices] = useState<ProviderOption[]>([]);
  const [boostCategories, setBoostCategories] = useState<string[]>([]);
  const [boostServices, setBoostServices] = useState<ProviderOption[]>([]);
  const [boostCategory, setBoostCategory] = useState('');
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [logsProducts, setLogsProducts] = useState<Array<{name:string;price:number;category:string}>>([]);
  const [logsCategory, setLogsCategory] = useState('All services');
  const [selectedLogsProduct, setSelectedLogsProduct] = useState<{name:string;price:number;category:string}|null>(null);


  const usesNumberProvider = title === 'Buy Numbers' || title === 'Temporary SMS';
  const usesBoostProvider = title === 'Boost Socials';

  useEffect(() => {
    if (!usesNumberProvider) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    fetch('/api/xclusiveplugs/sms-countries', { cache: 'no-store' })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load supported countries.');
        return data as Record<string, string>;
      })
      .then(data => {
        if (!active) return;
        const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
        const options = rows.map((row: any) => ({ id: String(row.country_id ?? row.id), name: String(row.country_name ?? row.name ?? row.country ?? '') })).filter((row: ProviderOption) => row.id && row.name);
        setProviderCountries(options);
        if (options.length) setCountry(current => options.some(item => item.id === current) ? current : options[0].id);
        if (!options.length) setCatalogueError('The provider returned no supported countries.');
      })
      .catch(error => { if (active) setCatalogueError(error instanceof Error ? error.message : 'Could not load provider countries.'); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [usesNumberProvider]);

  useEffect(() => {
    if (!usesNumberProvider || !providerCountries.length || !providerCountries.some(item => item.id === country)) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    setProviderServices([]);
    fetch('/api/xclusiveplugs/sms-services?country_id=' + encodeURIComponent(country), { cache: 'no-store' })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load services for this country.');
        return data as Record<string, string>;
      })
      .then(data => {
        if (!active) return;
        const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
        const options = rows.map((row: any) => ({ id: String(row.service_id ?? row.id), name: String(row.service_name ?? row.name ?? ''), price: Number(row.price), available: Number(row.available_quantity) })).filter((row: ProviderOption) => row.id && row.name);
        setProviderServices(options);
        if (options.length) setService(options[0].id);
        if (!options.length) setCatalogueError('No services are currently listed for this country.');
      })
      .catch(error => { if (active) setCatalogueError(error instanceof Error ? error.message : 'Could not load provider services.'); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [country, providerCountries, usesNumberProvider]);



  useEffect(() => {
    if (title !== 'Social Logs') return;
    let active=true;
    setCatalogueLoading(true); setCatalogueError('');
    fetch('/api/price-controls',{cache:'no-store'})
      .then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||'Could not load approved services.');return payload;})
      .then(payload=>{if(active)setLogsProducts(Array.isArray(payload?.products)?payload.products:[]);})
      .catch(error=>{if(active)setCatalogueError(error instanceof Error?error.message:'Could not load approved services.');})
      .finally(()=>{if(active)setCatalogueLoading(false);});
    return ()=>{active=false;};
  },[title]);

  useEffect(() => {
    if (!usesBoostProvider) return;
    let active = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    fetch('/api/xclusiveplugs/smm-categories', { cache: 'no-store' })
      .then(async response => { const payload = await response.json(); if (!response.ok) throw new Error(payload.error || 'Could not load boost categories.'); return payload; })
      .then(payload => {
        if (!active) return;
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        const categories = rows.map((row: any) => String(row.name ?? row.category ?? '')).filter(Boolean);
        setBoostCategories(categories);
        setBoostCategory(current => categories.includes(current) ? current : categories[0] || '');
        if (!categories.length) setCatalogueError('No boosting categories are currently available.');
      })
      .catch(error => { if (active) setCatalogueError(error instanceof Error ? error.message : 'Could not load boosting categories.'); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [usesBoostProvider]);

  useEffect(() => {
    if (!usesBoostProvider || !boostCategory) return;
    let active = true;
    setCatalogueLoading(true);
    fetch('/api/xclusiveplugs/smm-services?category=' + encodeURIComponent(boostCategory), { cache: 'no-store' })
      .then(async response => { const payload = await response.json(); if (!response.ok) throw new Error(payload.error || 'Could not load boosting services.'); return payload; })
      .then(payload => {
        if (!active) return;
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        setBoostServices(rows.map((row: any) => ({ id: String(row.service_id), name: String(row.service_name ?? row.name ?? ''), ratePerThousand: Number(row.rate_per_1000), min: Number(row.min), max: Number(row.max) })).filter((row: ProviderOption) => row.id && row.name));
      })
      .catch(error => { if (active) setCatalogueError(error instanceof Error ? error.message : 'Could not load boosting services.'); })
      .finally(() => { if (active) setCatalogueLoading(false); });
    return () => { active = false; };
  }, [boostCategory, usesBoostProvider]);

  const field = (label: string, child: React.ReactNode) => <label className="lx-service-field"><span>{label}</span>{child}</label>;
  const select = (value: string, setter: (v: string) => void, options: string[]) => <select value={value} onChange={e => setter(e.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select>;
  const unavailable = <div className="lx-provider-status"><ShieldCheck size={17}/><span><b>Provider connection required</b><small>This panel is being prepared. Live availability, Naira pricing and order submission will appear after a verified provider is connected.</small></span></div>;
  const numberProviderStatus = <div className="lx-provider-status"><ShieldCheck size={17}/><span><b>XclusivePlugs live SMS catalogue</b><small>Live country availability and service prices are shown in NGN. Checkout will be enabled after customer-wallet settlement safeguards are completed.</small></span></div>;
  const submit = (event: React.FormEvent) => event.preventDefault();

  let form: React.ReactNode = null;
  if (usesNumberProvider) {
    const countryOptions = providerCountries.length ? providerCountries : [];
    const serviceOptions = providerServices.length ? providerServices : [];
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Country', <select value={country} onChange={e => setCountry(e.target.value)} disabled={catalogueLoading && !countryOptions.length}>
        {countryOptions.map(option => <option key={option.id} value={option.id}>{option.name}{Number.isFinite(option.price) ? ` · ₦${option.price!.toLocaleString('en-NG')}` : ''}{Number.isFinite(option.available) ? ` · ${option.available} available` : ''}</option>)}
        {!countryOptions.length && <option value="">{catalogueLoading ? 'Loading countries…' : 'Provider countries unavailable'}</option>}
      </select>)}
      {field('Service', <select value={service} onChange={e => setService(e.target.value)} disabled={!serviceOptions.length}>
        {serviceOptions.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        {!serviceOptions.length && <option value="">{catalogueLoading ? 'Loading services…' : 'No services available'}</option>}
      </select>)}
      {title === 'Buy Numbers' && field('Number type', select('Standard', () => {}, ['Standard']))}
      {catalogueLoading && <small className="lx-catalogue-loading">Checking provider catalogue…</small>}
      {catalogueError && <p className="lx-catalogue-error" role="status">{catalogueError}</p>}
      {numberProviderStatus}
      <button className="lx-panel-primary" type="button" disabled>Check availability <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Boost Socials') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Platform', select(platform, setPlatform, platforms))}
      {field('Promotion type', select(action, setAction, ['Followers', 'Likes', 'Views', 'Comments', 'Shares', 'Subscribers']))}
      {field('Public post or profile link', <input value={target} onChange={e => setTarget(e.target.value)} placeholder="https://..." />)}
      {field('Quantity', <input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)} />)}
      {field('Boost category', <select value={boostCategory} onChange={e => setBoostCategory(e.target.value)}>{boostCategories.map(item => <option key={item} value={item}>{item}</option>)}</select>)}
      {field('Available service', <select value={service} onChange={e => setService(e.target.value)}>{boostServices.map(item => <option key={item.id} value={item.id}>{item.name} · ₦{(item.ratePerThousand || 0).toLocaleString('en-NG')} / 1,000 · min {item.min} · max {item.max}</option>)}</select>)}
      {catalogueLoading && <small className="lx-catalogue-loading">Loading live services…</small>}
      {catalogueError && <p className="lx-catalogue-error" role="status">{catalogueError}</p>}
      <div className="lx-provider-status"><ShieldCheck size={17}/><span><b>XclusivePlugs live boosting catalogue</b><small>Live service rates are displayed in Naira. Checkout remains unavailable until the customer-wallet order flow is verified.</small></span></div>
      <button className="lx-panel-primary" type="button" disabled>Continue <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Telegram Stars') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Recipient Telegram username', <input value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="@username" />)}
      {field('Stars package', select(quantity, setQuantity, ['50', '100', '250', '500', '1000', '2500']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Continue <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'eSIM') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Destination', select(country, setCountry, fallbackCountries))}
      {field('Data package', select(plan, setPlan, ['1 GB', '3 GB', '5 GB', '10 GB', '20 GB', 'Unlimited (where available)']))}
      {field('Validity', select(duration, setDuration, ['7 days', '15 days', '30 days']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Find eSIM plans <ArrowRight size={16}/></button>
    </form>;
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
    form = <div style={{display:'grid',gap:16}}>
      <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
        {['All services','VPN & Privacy','Proxy Services','Digital Subscriptions'].map(category=><button key={category} type="button" onClick={()=>{setLogsCategory(category);setSelectedLogsProduct(null);}} style={{border:'1px solid '+(logsCategory===category?'#b58d47':'#e1e7ef'),background:logsCategory===category?'#102746':'#fff',color:logsCategory===category?'#fff':'#26344a',borderRadius:999,padding:'9px 14px',fontWeight:700,fontSize:12,cursor:'pointer'}}>{category}</button>)}
      </div>
      <div style={{borderRadius:16,padding:16,background:'linear-gradient(120deg,#0b2042,#183b70)',color:'#fff'}}>
        <span style={{fontSize:10,fontWeight:800,letterSpacing:'.15em',color:'#e7c878'}}>LOGIFYX DIGITAL SERVICES</span>
        <h3 style={{margin:'7px 0',fontSize:20}}>Choose a service</h3>
        <p style={{margin:0,fontSize:13,lineHeight:1.6,color:'#d8e2f0'}}>Browse approved subscriptions, VPN and privacy products, and proxy services. Prices are shown in Naira.</p>
      </div>
      {catalogueLoading&&<div className="lx-catalogue-loading">Loading approved services…</div>}
      {catalogueError&&<p className="lx-catalogue-error" role="status">{catalogueError}</p>}
      {!catalogueLoading&&!catalogueError&&!logsProducts.length&&<div className="lx-provider-status"><ShieldCheck size={18}/><span><b>Catalogue is being prepared</b><small>Approved products and their LogifyX prices will appear here once an administrator publishes them.</small></span></div>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,220px),1fr))',gap:12}}>
        {logsProducts.filter(product=>logsCategory==='All services'||product.category===logsCategory).map(product=><article key={product.name} style={{border:'1px solid '+(selectedLogsProduct?.name===product.name?'#b58d47':'#e4e9f0'),borderRadius:14,padding:15,background:selectedLogsProduct?.name===product.name?'#fffaf0':'#fff',boxShadow:'0 6px 18px rgba(15,35,60,.05)'}}>
          <small style={{color:'#a77b32',fontWeight:800,letterSpacing:'.08em'}}>{product.category}</small>
          <h4 style={{margin:'8px 0',color:'#102746',fontSize:15}}>{product.name}</h4>
          <strong style={{display:'block',fontSize:20,color:'#102746',marginBottom:12}}>₦{product.price.toLocaleString('en-NG')}</strong>
          <button type="button" onClick={()=>setSelectedLogsProduct(product)} style={{width:'100%',border:0,borderRadius:9,padding:11,background:selectedLogsProduct?.name===product.name?'#b58d47':'#102746',color:'#fff',fontWeight:800,cursor:'pointer'}}>{selectedLogsProduct?.name===product.name?'Selected ✓':'Select service'}</button>
        </article>)}
      </div>
      {selectedLogsProduct&&<div style={{border:'1px solid #eadfc9',background:'#fffdf7',borderRadius:14,padding:15}}>
        <b style={{color:'#102746'}}>Your selection</b><div style={{display:'flex',justifyContent:'space-between',gap:12,marginTop:8,alignItems:'center'}}><span>{selectedLogsProduct.name}</span><strong style={{whiteSpace:'nowrap'}}>₦{selectedLogsProduct.price.toLocaleString('en-NG')}</strong></div>
        <small style={{display:'block',color:'#68778b',marginTop:9}}>Checkout for this catalogue is being connected to the verified OPay order flow. Selecting a service does not place an order or charge your wallet.</small>
        <button type="button" className="lx-panel-primary" disabled style={{marginTop:12,opacity:.6}}>Purchase — coming soon</button>
      </div>}
      <div className="lx-safe-notice"><ShieldCheck size={20}/><div><b>Safe, verified listings only</b><p>We do not sell Facebook, Instagram or other social-media account logins, passwords, cookies, session tokens, or access to third-party accounts. For Facebook page promotion and engagement, use the separate Boost Socials panel.</p></div></div>
    </div>;
  } else if (title === 'Number History' || title === 'Order History' || title === 'Account History') {
    form = <div className="lx-history-gate"><p>Sign in to view your {title.toLowerCase()} securely in your LogifyX dashboard.</p><button className="lx-panel-primary" onClick={onRequireLogin}>Sign in to continue <ArrowRight size={16}/></button></div>;
  } else if (title === 'Support' || title === 'Ask Questions') {
    form = <div className="lx-history-gate"><p>Our support team can help with services, payments and orders.</p><button className="lx-panel-primary" onClick={onSupport}>Continue to support <ArrowRight size={16}/></button></div>;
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
