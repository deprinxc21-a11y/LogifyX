import { useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';

type Props = {
  title: string;
  detail: string;
  onClose: () => void;
  onRequireLogin: () => void;
  onSupport: () => void;
};

const countries = ['Nigeria', 'United States', 'United Kingdom', 'Canada', 'Germany', 'France', 'India', 'Indonesia', 'Brazil', 'South Africa'];
const platforms = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Telegram'];
const services = ['WhatsApp', 'Telegram', 'Instagram', 'Facebook', 'Google', 'Other'];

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

  const field = (label: string, child: React.ReactNode) => <label className="lx-service-field"><span>{label}</span>{child}</label>;
  const select = (value: string, setter: (v: string) => void, options: string[]) => <select value={value} onChange={e => setter(e.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select>;
  const unavailable = <div className="lx-provider-status"><ShieldCheck size={17}/><span><b>Provider connection required</b><small>This panel is being prepared. Live availability, Naira pricing and order submission will appear after a verified provider is connected.</small></span></div>;
  const submit = (event: React.FormEvent) => event.preventDefault();

  let form: React.ReactNode = null;
  if (title === 'Buy Numbers' || title === 'Temporary SMS') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Country', select(country, setCountry, countries))}
      {field('Service', select(service, setService, services))}
      {title === 'Buy Numbers' && field('Number type', select('Standard', () => {}, ['Standard', 'Non-VoIP']))}
      {unavailable}
      <button className="lx-panel-primary" type="button" disabled>Check availability <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Boost Socials') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Platform', select(platform, setPlatform, platforms))}
      {field('Promotion type', select(action, setAction, ['Followers', 'Likes', 'Views', 'Comments', 'Shares', 'Subscribers']))}
      {field('Public post or profile link', <input value={target} onChange={e => setTarget(e.target.value)} placeholder="https://..." />)}
      {field('Quantity', <input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)} />)}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Continue <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Telegram Stars') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Recipient Telegram username', <input value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="@username" />)}
      {field('Stars package', select(quantity, setQuantity, ['50', '100', '250', '500', '1000', '2500']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Continue <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'eSIM') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Destination', select(country, setCountry, countries))}
      {field('Data package', select(plan, setPlan, ['1 GB', '3 GB', '5 GB', '10 GB', '20 GB', 'Unlimited (where available)']))}
      {field('Validity', select(duration, setDuration, ['7 days', '15 days', '30 days']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Find eSIM plans <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Rentals') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Country', select(country, setCountry, countries))}
      {field('Service', select(service, setService, services))}
      {field('Rental duration', select(duration, setDuration, ['1 day', '3 days', '7 days', '14 days', '30 days']))}
      {unavailable}<button className="lx-panel-primary" type="button" disabled>Find rental numbers <ArrowRight size={16}/></button>
    </form>;
  } else if (title === 'Proxies') {
    form = <form className="lx-service-form" onSubmit={submit}>
      {field('Proxy type', select(proxyType, setProxyType, ['Residential', 'Datacenter', 'Mobile', 'ISP']))}
      {field('Location', select(country, setCountry, countries))}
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
