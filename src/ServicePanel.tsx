import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';

type Props = {
  title: string;
  detail: string;
  onClose: () => void;
  onRequireLogin: () => void;
  onSupport: () => void;
};

type ProviderOption = { id: string; name: string; price?: number; available?: number; ratePerThousand?: number; min?: number; max?: number };
const fallbackCountries = ['Nigeria', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'India', 'Indonesia', 'Brazil', 'South Africa'];
const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Telegram'];
const fallbackServices = ['WhatsApp', 'Telegram', 'Instagram', 'Facebook', 'Google', 'Other'];

export default function ServicePanel({ title, detail, onClose, onRequireLogin, onSupport }: Props) {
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
    form = <div className="lx-safe-notice"><ShieldCheck size={22}/><div><b>Safe digital services only</b><p>LogifyX will not list or sell third-party social-media logins, passwords, cookies, session tokens or accounts obtained without authorization. This section can offer compliant social-media analytics, account-management tools and authorized digital products instead.</p></div></div>;
  } else if (title === 'Number History' || title === 'Order History' || title === 'Account History') {
    form = <div className="lx-history-gate"><p>Sign in to view your {title.toLowerCase()} securely in your LogifyX dashboard.</p><button className="lx-panel-primary" onClick={onRequireLogin}>Sign in to continue <ArrowRight size={16}/></button></div>;
  } else if (title === 'Support' || title === 'Ask Questions') {
    form = <div className="lx-history-gate"><p>Our support team can help with services, payments and orders.</p><button className="lx-panel-primary" onClick={onSupport}>Continue to support <ArrowRight size={16}/></button></div>;
  } else {
    form = <div className="lx-history-gate"><p>{detail}</p></div>;
  }

  return <div className="drawer-backdrop lx-panel-backdrop" role="presentation" onClick={onClose}>
    <section className="lx-service-panel lx-service-panel-expanded" role="dialog" aria-modal="true" aria-labelledby="lx-service-title" onClick={event => event.stopPropagation()}>
      <button className="lx-panel-close" type="button" onClick={onClose} aria-label="Close panel"><X size={20}/></button>
      <span className="lx-panel-eyebrow">LOGIFYX SERVICE</span><h2 id="lx-service-title">{title}</h2><p>{detail}</p>
      {form}
    </section>
  </div>;
}
