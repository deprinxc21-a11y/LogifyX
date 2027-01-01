import React, { useEffect, useState } from 'react';
import './approved-homepage.css';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, Globe, MessageCircle, ShieldCheck, Smartphone, Radio, Clock3, Instagram, Facebook, Youtube, Star, ShoppingBag, BadgeCheck, Zap, Menu, Search, Bell, Headphones, BookOpen, LifeBuoy } from 'lucide-react';

type Banner = {id:string;title:string;description:string;imageUrl:string;alt:string;buttonText:string;destinationUrl:string;active:boolean;order:number};
type QuickLink = {title:string;description:string;icon:any};
type Props = { banners: Banner[]; activeBanner:number; onBannerChange:(index:number)=>void; onService:(title:string)=>void; onQuickLink:(title:string)=>void; onFundWallet:()=>void; socialLinks:any[]; quickLinks:QuickLink[]; previewConfig?:Record<string,any> };
const services = [
 ['Virtual Numbers','Get virtual numbers for supported countries and services. Receive verification messages with a simple, guided checkout.',['Multiple destinations','Fast digital delivery','Secure wallet checkout'],'Smartphone'],
 ['Temporary SMS','Receive temporary SMS messages for supported online services without using your personal number.',['Simple activation','Supported services','Clear availability'],'Radio'],
 ['Number Rentals','Choose longer-term number rental options for services that need continued access.',['Flexible durations','Country options','Renewal guidance'],'Clock3'],
 ['Social Logs','Explore available social log services with clear product details and secure order tracking.',['Clear product details','Secure checkout','Order tracking'],'ShieldCheck'],
 ['Boost Socials','Explore social media growth and engagement services for supported platforms.',['Multiple platforms','Straightforward ordering','Support available'],'Instagram'],
 ['eSIM','Find digital SIM plans for supported destinations and compatible devices.',['Digital activation','Destination options','No physical SIM'],'Globe'],
 ['Proxies','Explore proxy options for supported browsing, testing and connectivity needs.',['Location choices','Connection options','Setup guidance'],'ShieldCheck'],
 ['Telegram Stars','Explore Telegram Stars packages and availability through LogifyX.',['Package options','Secure wallet','Order support'],'Star'],
 ['Website Design','Get a professional website, landing page or business web presence built around your goals.',['Responsive layouts','Modern design','Project support'],'Globe'],
 ['Online Store','Launch an online store with product pages, checkout and a clear customer experience.',['Storefront setup','Mobile-friendly','Launch guidance'],'ShoppingBag'],
 ['Business Verification','Get guidance on business verification requirements and available verification assistance.',['Requirements guidance','Eligibility review','Support available'],'BadgeCheck']
] as const;
const faqs = [
 ['How do I create a LogifyX account?','Select Create Free Account or Register, then follow the secure sign-up steps.'],
 ['How do I fund my wallet?','Sign in, open Fund Wallet and follow the available OPay payment instructions. Payments are credited after verification.'],
 ['How do I place an order?','Choose a service or product, review its details and price, then complete checkout using your wallet where supported.'],
 ['How can I track my order?','Sign in and open your account order history to review available order updates.'],
 ['How do I contact support?','Use the Support links on this page or contact the LogifyX team from your account.']
];
type CareCard = {title:string;description:string;action:string};
const defaultCare = {enabled:true,title:'Customer Care – Ads and Promotions',description:'Need help with an ad, a promotion, or your order? Our team is here to make shopping, selling and support on LogifyX simple and stress-free.',cards:[
 {title:'Get Help',description:'Instant support and order assistance',action:'Support'},
 {title:'Learn About',description:'Guides, ads and promotions',action:'FAQ'},
 {title:'Ask Questions',description:'FAQs and quick answers',action:'FAQ'},
 {title:'Chat with Us',description:'Talk to our care team',action:'Support'}
] as CareCard[]};
const iconFor = (name:string) => ({Smartphone,Radio,Clock3,ShieldCheck,Instagram,Globe,Star,ShoppingBag,BadgeCheck} as Record<string,any>)[name] || Zap;
type LiveActivityItem = {id:string;name:string;detail:string;amountKobo:number;createdAt:string;kind:'deposit'|'purchase';sample?:boolean};
const sampleDate=()=>new Date().toISOString();
const depositSamples:LiveActivityItem[]=[
 {id:'sample-deposit-a',name:'A***e',detail:'via Bank Transfer',amountKobo:250000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-b',name:'M***i',detail:'via Bank Transfer',amountKobo:500000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-c',name:'T***a',detail:'via Bank Transfer',amountKobo:1000000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-d',name:'K***n',detail:'via Bank Transfer',amountKobo:2000000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-e',name:'R***y',detail:'via Bank Transfer',amountKobo:250000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-f',name:'B***o',detail:'via Bank Transfer',amountKobo:500000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-g',name:'S***e',detail:'via Bank Transfer',amountKobo:1000000,createdAt:sampleDate(),kind:'deposit',sample:true},
 {id:'sample-deposit-h',name:'J***u',detail:'via Bank Transfer',amountKobo:2000000,createdAt:sampleDate(),kind:'deposit',sample:true}
];
const purchaseSamples:LiveActivityItem[]=[
 {id:'sample-purchase-a',name:'A***e',detail:'USA Virtual Number Purchased',amountKobo:150000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-b',name:'M***i',detail:'UK Virtual Number Purchased',amountKobo:250000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-c',name:'T***a',detail:'eSIM Plan Purchased',amountKobo:750000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-d',name:'K***n',detail:'Social Media Boost Purchased',amountKobo:500000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-e',name:'R***y',detail:'USA Virtual Number Purchased',amountKobo:200000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-f',name:'B***o',detail:'UK Virtual Number Purchased',amountKobo:300000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-g',name:'S***e',detail:'eSIM Plan Purchased',amountKobo:900000,createdAt:sampleDate(),kind:'purchase',sample:true},
 {id:'sample-purchase-h',name:'J***u',detail:'Social Media Boost Purchased',amountKobo:650000,createdAt:sampleDate(),kind:'purchase',sample:true}
];
function LiveActivityCard({kind,items,delay=0,hasSamples=false}:{kind:'deposit'|'purchase';items:LiveActivityItem[];delay?:number;hasSamples?:boolean}) {
 const [step,setStep]=useState(0); const [paused,setPaused]=useState(false); const [animate,setAnimate]=useState(true); const count=items.length;
 useEffect(()=>{setStep(0);setAnimate(true);},[count]);
 useEffect(()=>{if(count<2||paused)return;let interval:ReturnType<typeof setInterval>|undefined;const start=setTimeout(()=>{interval=setInterval(()=>{setStep(current=>{const next=current+1;if(next>=count){setTimeout(()=>{setAnimate(false);setStep(0);requestAnimationFrame(()=>requestAnimationFrame(()=>setAnimate(true)));},620);return next;}return next;});},2800);},delay);return()=>{clearTimeout(start);if(interval)clearInterval(interval);};},[count,paused,delay]);
 const rows=count?[...items,...items,...items].slice(0,count*2+3):[];
 const money=(v:number)=>'₦'+(v/100).toLocaleString('en-NG',{minimumFractionDigits:0,maximumFractionDigits:2});
 const ago=(value:string)=>{const t=Date.parse(value);if(!Number.isFinite(t))return 'Recently';const mins=Math.max(0,Math.floor((Date.now()-t)/60000));if(mins<1)return 'Just now';if(mins<60)return mins+' min'+(mins===1?'':'s')+' ago';const hrs=Math.floor(mins/60);if(hrs<24)return hrs+' hr'+(hrs===1?'':'s')+' ago';return Math.floor(hrs/24)+' days ago';};
 const transform=animate?'translateY(calc((1 - '+(count+step)+') * var(--lx-live-row-height)))':'translateY(calc((1 - '+count+') * var(--lx-live-row-height)))';
 return <article className="lx-live-card" onPointerDown={()=>setPaused(true)} onPointerUp={()=>setPaused(false)} onPointerCancel={()=>setPaused(false)} onPointerLeave={()=>setPaused(false)} onTouchStart={()=>setPaused(true)} onTouchEnd={()=>setPaused(false)}>
  <header className="lx-live-card-header"><img src="/logifyx-official.png" alt="LogifyX"/><h2>{kind==='deposit'?'Live Deposits':'Live Purchases'}</h2><span className="lx-live-badge"><i/>LIVE</span></header>
  <div className="lx-live-viewport" aria-live="polite">
   {count>0?<div className="lx-live-track" style={{transform}}>
    {rows.map((item,i)=>{const active=i===count+step;const relative=i-(count+step);return <div key={item.id+'-'+i} className={'lx-live-row '+(active?'is-active':Math.abs(relative)===1?'is-near':'is-hidden')}>
      <span className="lx-live-avatar">{item.name.charAt(0).toUpperCase()}</span><span className="lx-live-copy"><b>{item.name}</b><small>{kind==='deposit'?'via Bank Transfer':item.detail} · {ago(item.createdAt)}</small></span><span className="lx-live-value"><strong>{kind==='deposit'?'+':''}{money(item.amountKobo)}</strong><small>{kind==='deposit'?'Success':'Completed'}</small></span>
    </div>;})}
   </div>:<div className="lx-live-empty"><span className="lx-live-avatar">L</span><span className="lx-live-copy"><b>Waiting for recent activity</b><small>Verified {kind==='deposit'?'deposits':'completed purchases'} will appear here.</small></span><span className="lx-live-value"><small>—</small></span></div>}
  </div>
  {hasSamples&&<div className="lx-live-sample-note">Sample Preview</div>}
 </article>;
}
function mergeLiveRows(realRows:LiveActivityItem[],samples:LiveActivityItem[]){
 const unique=[...new Map(realRows.filter(x=>x&&typeof x.id==='string').map(x=>[x.id,x])).values()];
 const real=unique.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
 if(real.length>=8)return {items:real,hasSamples:false};
 return {items:[...real,...samples.slice(0,Math.max(0,8-real.length))],hasSamples:true};
}
function LiveActivitySection(){
 const [deposits,setDeposits]=useState<LiveActivityItem[]>([]);const [purchases,setPurchases]=useState<LiveActivityItem[]>([]);
 useEffect(()=>{let active=true;const load=()=>fetch('/api/live-activity',{headers:{accept:'application/json'},cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(!active||!data)return;setDeposits(Array.isArray(data.deposits)?data.deposits:[]);setPurchases(Array.isArray(data.purchases)?data.purchases:[]);}).catch(()=>{});void load();const timer=setInterval(load,60000);return()=>{active=false;clearInterval(timer);};},[]);
 const depositRows=mergeLiveRows(deposits,depositSamples);const purchaseRows=mergeLiveRows(purchases,purchaseSamples);
 return <section className="lx-live-activity-stack" aria-label="Live customer activity"><LiveActivityCard kind="deposit" items={depositRows.items} hasSamples={depositRows.hasSamples}/><LiveActivityCard kind="purchase" items={purchaseRows.items} delay={1400} hasSamples={purchaseRows.hasSamples}/></section>;
}
export default function ApprovedHomepage({banners,activeBanner,onBannerChange,onService,onQuickLink,onFundWallet,socialLinks,quickLinks,previewConfig}:Props) {
 const [faqOpen,setFaqOpen]=useState<number|null>(null);
 const [bannerAspectRatio,setBannerAspectRatio]=useState<string>('auto');
 const touchStartX=React.useRef<number|null>(null);
 const handleBannerTouchStart=(event:React.TouchEvent<HTMLDivElement>)=>{touchStartX.current=event.touches[0]?.clientX??null};
 const handleBannerTouchEnd=(event:React.TouchEvent<HTMLDivElement>)=>{if(touchStartX.current===null||banners.length<2)return;const delta=event.changedTouches[0].clientX-touchStartX.current;touchStartX.current=null;if(Math.abs(delta)>45)onBannerChange((activeBanner+(delta<0?1:-1)+banners.length)%banners.length)};
 const [care,setCare]=useState(defaultCare);
 const [hero,setHero]=useState({badge:'',headline:'Your Trusted Digital Marketplace',subheadline:'Get premium digital products and services at the best prices in Nigeria.',imageUrl:'',positionX:50,positionY:50,zoom:1,textVisible:true,textLayout:'side',textAlign:'left',textSize:48,textColor:'#FFFFFF'});
 useEffect(()=>{if(previewConfig){const h=previewConfig.hero||{};setHero(current=>({...current,...h}));const c=previewConfig.homepage?.customerCare;if(c)setCare(current=>({...current,...c,cards:Array.isArray(c.cards)?c.cards:current.cards}));return;}let active=true;fetch('/api/site-config',{headers:{accept:'application/json'}}).then(r=>r.ok?r.json():null).then(data=>{const heroValue=data?.config?.hero;if(active&&heroValue&&typeof heroValue==='object')setHero(current=>({...current,badge:typeof heroValue.badge==='string'?heroValue.badge:current.badge,headline:typeof heroValue.headline==='string'?heroValue.headline:current.headline,subheadline:typeof heroValue.subheadline==='string'?heroValue.subheadline:current.subheadline,imageUrl:typeof heroValue.imageUrl==='string'?heroValue.imageUrl:'',positionX:Number.isFinite(heroValue.positionX)?Math.max(0,Math.min(100,heroValue.positionX)):50,positionY:Number.isFinite(heroValue.positionY)?Math.max(0,Math.min(100,heroValue.positionY)):50,zoom:Number.isFinite(heroValue.zoom)?Math.max(1,Math.min(3,heroValue.zoom)):1,textVisible:typeof heroValue.textVisible==='boolean'?heroValue.textVisible:true,textLayout:['full','side','center','top'].includes(heroValue.textLayout)?heroValue.textLayout:'side',textAlign:['left','center','right'].includes(heroValue.textAlign)?heroValue.textAlign:'left',textSize:Number.isFinite(heroValue.textSize)?Math.max(18,Math.min(76,heroValue.textSize)):48,textColor:typeof heroValue.textColor==='string'&&/^#[0-9a-f]{6}$/i.test(heroValue.textColor)?heroValue.textColor:'#FFFFFF'}));const value=data?.config?.homepage?.customerCare;if(!active||!value||typeof value!=='object')return;setCare(current=>({...current,enabled:typeof value.enabled==='boolean'?value.enabled:current.enabled,title:typeof value.title==='string'?value.title:current.title,description:typeof value.description==='string'?value.description:current.description,cards:Array.isArray(value.cards)?value.cards.slice(0,4).map((card:any,i:number)=>({title:typeof card?.title==='string'?card.title:current.cards[i]?.title??'Help',description:typeof card?.description==='string'?card.description:current.cards[i]?.description??'',action:typeof card?.action==='string'?card.action:current.cards[i]?.action??'Support'})):current.cards}));}).catch(()=>{});return()=>{active=false}},[]);
 const scrollShop=()=>document.getElementById('shop')?.scrollIntoView({behavior:'smooth',block:'start'});
 return <div className="lx-approved-home">
  <section className={"lx-approved-hero lx-hero-text-"+hero.textLayout}>
   <div className="lx-approved-hero-copy" style={{display:hero.textVisible?"block":"none",textAlign:hero.textAlign,color:hero.textColor}}><span className="lx-approved-pill">{hero.badge}</span><h1 style={{fontSize:"clamp(24px, "+(hero.textSize/10)+"vw, "+hero.textSize+"px)",color:hero.textColor}}>{hero.headline}</h1><p style={{color:hero.textColor}}>{hero.subheadline}</p><div className="lx-approved-actions"><button onClick={scrollShop}>Explore Marketplace <ArrowRight size={17}/></button><button className="lx-approved-outline" onClick={()=>document.getElementById('lx-services')?.scrollIntoView({behavior:'smooth'})}>Why LogifyX</button></div></div>
   {hero.imageUrl&&<div className="lx-approved-hero-photo" style={{backgroundImage:"url("+hero.imageUrl+")",backgroundSize:(hero.zoom*100)+"%",backgroundPosition:hero.positionX+"% "+hero.positionY+"%",backgroundRepeat:"no-repeat"}} role="img" aria-label="Uploaded homepage hero image"/>}
  </section>
  {banners.length>0&&<section className="lx-featured-offers-restored" aria-label="LogifyX Featured Offers">
   <div className="lx-featured-offers-restored-heading"><span/><h2>LOGIFYX FEATURED OFFERS</h2><span/></div><i className="lx-featured-offers-restored-square" aria-hidden="true"/>
   <div className="lx-featured-banner" style={{aspectRatio:bannerAspectRatio}} onTouchStart={handleBannerTouchStart} onTouchEnd={handleBannerTouchEnd}>
    <div className="lx-featured-banner-viewport">
     <div className="lx-featured-banner-track" style={{transform:`translate3d(-${activeBanner*100}%,0,0)`}}>
      {banners.map((b,i)=><a key={b.id} className="lx-featured-banner-slide" href={b.destinationUrl||'#shop'} aria-hidden={i!==activeBanner} tabIndex={i===activeBanner?0:-1}>
       <img src={b.imageUrl} alt={b.alt||b.title||'LogifyX featured offer'} onLoad={event=>{if(i===0){const img=event.currentTarget;if(img.naturalWidth&&img.naturalHeight)setBannerAspectRatio(`${img.naturalWidth} / ${img.naturalHeight}`)}}}/>
      </a>)}
     </div>
    </div>
    {banners.length>1&&<><button type="button" className="lx-featured-banner-arrow lx-featured-banner-prev" aria-label="Previous banner" onClick={()=>onBannerChange((activeBanner-1+banners.length)%banners.length)}><ChevronLeft/></button><button type="button" className="lx-featured-banner-arrow lx-featured-banner-next" aria-label="Next banner" onClick={()=>onBannerChange((activeBanner+1)%banners.length)}><ChevronRight/></button></>}
   </div>
  </section>}
  <section className="lx-approved-quick-links" aria-labelledby="lx-approved-quick-title"><header><span/><h2 id="lx-approved-quick-title">Quick Links</h2><span/></header><p>Access all tools and services quickly</p><div>{quickLinks.map(item=>{const Icon=item.icon;return <button key={item.title} onClick={()=>onQuickLink(item.title)}><span><Icon size={22}/></span><b>{item.title}</b><small>{item.description}</small><ChevronRight size={17}/></button>})}</div></section>
  <section id="lx-services" className="lx-approved-services"><header><h2>Everything LogifyX Does</h2><p>One wallet. Every digital service you need.</p></header><div>{services.map(([name,desc,benefits,icon])=>{const Icon=iconFor(icon);const serviceTitle=name==='Number Rentals'?'Rentals':name==='Online Store'?'Online Store Setup':name;return <article key={name}><span className="lx-approved-service-icon"><Icon size={23}/></span><h3>{name}</h3><p>{desc}</p><ul>{benefits.map(x=><li key={x}><Check size={15}/>{x}</li>)}</ul><footer><b>View pricing</b><span><button onClick={()=>onService(serviceTitle)}>Buy</button><button className="learn" onClick={()=>onService(serviceTitle)}>Learn More</button></span></footer></article>})}</div></section>
  <LiveActivitySection />
  <section className="lx-approved-testimonials"><h2>What Nigerians Are Saying</h2><p className="lx-approved-demo-note">Illustrative sample reviews — not verified customer endorsements.</p><div>{[['“Easy to navigate and the service options are clear.”','Sample customer'],['“I like having different digital services in one place.”','Sample customer'],['“The checkout steps are straightforward.”','Sample customer']].map(([quote,by])=><article key={quote}><div>★★★★★</div><p>{quote}</p><b>{by}</b></article>)}</div></section>
  <section className="lx-approved-cta"><h2>Ready to get started?</h2><p>Explore digital services designed to make your next step simple.</p><button onClick={()=>onFundWallet()}>Create Free Account <ArrowRight size={17}/></button></section>
  <section className="lx-approved-faq" id="lx-faq"><h2>Frequently Asked Questions</h2>{faqs.map(([q,a],i)=><article key={q}><button aria-expanded={faqOpen===i} onClick={()=>setFaqOpen(faqOpen===i?null:i)}>{q}<ChevronDown className={faqOpen===i?'open':''}/></button>{faqOpen===i&&<p>{a}</p>}</article>)}</section>
  {care.enabled&&<section className="lx-customer-care-promo" aria-labelledby="lx-care-title">
   <div className="lx-care-panel">
    <span className="lx-care-eyebrow">WE’RE HERE TO HELP</span>
    <h2 id="lx-care-title">{care.title}</h2>
    <p>{care.description}</p>
    <div className="lx-care-cards">
     {care.cards.map((card,i)=><button key={i} onClick={()=>{if(card.action==='FAQ'){document.getElementById('lx-faq')?.scrollIntoView({behavior:'smooth',block:'start'});setFaqOpen(card.title==='Ask Questions'?4:0)}else if(card.action==='Promotions'){document.querySelector('.lx-approved-featured')?.scrollIntoView({behavior:'smooth',block:'start'})}else onService('Support')}}><span>{i===0?<LifeBuoy/>:i===1?<BookOpen/>:i===2?<MessageCircle/>:<span className="lx-care-chat-icon"><Headphones/><i/></span>}</span><strong>{card.title}</strong><small>{card.description}</small><ArrowRight/></button>)}
    </div>
   </div>
  </section>}
  <style>{`
   .lx-customer-care-promo{width:min(1180px,calc(100% - 32px));margin:28px auto 34px}
   .lx-care-trust{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;background:#0A1F44;color:#fff;border-radius:16px 16px 0 0;padding:18px 14px}
   .lx-care-trust>div{min-height:72px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;border-right:1px solid #ffffff55}
   .lx-care-trust>div:last-child{border:0}.lx-care-trust svg{width:27px;height:27px;color:#FFC400;stroke-width:2.2}
   .lx-care-trust b{font-size:14px;line-height:1.2}
   .lx-care-panel{position:relative;overflow:hidden;padding:clamp(24px,4vw,48px);border:1px solid #d9e2ee;border-radius:0 0 22px 22px;background:radial-gradient(ellipse at 82% 10%,#1b365b 0,transparent 42%),linear-gradient(135deg,#071831,#10294b 58%,#08182f);color:#fff;box-shadow:0 18px 42px #0a1f4420}
   .lx-care-panel:before,.lx-care-panel:after{content:"";position:absolute;width:320px;height:320px;border:1px solid #ffc40022;border-radius:50%;pointer-events:none}
   .lx-care-panel:before{right:-150px;top:-210px}.lx-care-panel:after{left:-240px;bottom:-260px}
   .lx-care-eyebrow{display:block;text-align:center;color:#FFC400;font-size:11px;font-weight:900;letter-spacing:.18em;margin-bottom:10px}
   .lx-care-panel h2{position:relative;margin:0 auto 14px;max-width:700px;text-align:center;font-size:clamp(25px,3.5vw,38px);line-height:1.12;letter-spacing:-.025em}
   .lx-care-panel>p{position:relative;max-width:760px;margin:0 auto 20px;text-align:center;color:#d8e2f0;font-size:clamp(14px,1.7vw,18px);line-height:1.65}
   .lx-care-cards{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;max-width:850px;margin:0 auto}
   .lx-care-cards>button{position:relative;display:grid;grid-template-columns:48px minmax(0,1fr) 18px;grid-template-rows:auto auto;align-items:center;column-gap:11px;min-height:104px;padding:14px;border:1px solid #f8df9a;border-radius:19px;background:linear-gradient(135deg,#ffca36,#f0b923);color:#091d3c;text-align:left;box-shadow:0 8px 18px #0002;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease}
   .lx-care-cards>button:nth-child(2),.lx-care-cards>button:nth-child(3){background:linear-gradient(135deg,#fff0bd,#e9c56f)}
   .lx-care-cards>button:hover{transform:translateY(-3px);box-shadow:0 13px 24px #0003}
   .lx-care-cards>button>span{grid-row:1/3;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:#0A1F44;color:#FFC400;box-shadow:0 5px 14px #06142c25}
   .lx-care-cards>button>span svg{width:27px;height:27px;stroke-width:2}
   .lx-care-cards>button>strong{font-size:clamp(16px,2vw,20px);line-height:1.15}
   .lx-care-cards>button>small{align-self:start;margin-top:6px;font-size:14px;line-height:1.35;font-weight:650;color:#23334b}
   .lx-care-cards>button>svg{grid-column:3;grid-row:1/3;width:19px;height:19px}
   .lx-care-chat-icon{position:relative}.lx-care-chat-icon i{position:absolute;right:3px;top:3px;width:10px;height:10px;border:2px solid #0A1F44;border-radius:50%;background:#28bf82}
   @media(max-width:600px){.lx-customer-care-promo{width:calc(100% - 24px);margin:18px auto 24px}.lx-care-trust{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 0;padding:15px 10px}.lx-care-trust>div{min-height:62px}.lx-care-trust>div:nth-child(2){border-right:0}.lx-care-trust>div:nth-child(3),.lx-care-trust>div:nth-child(4){border-top:1px solid #ffffff35;padding-top:12px}.lx-care-trust b{font-size:12px}.lx-care-panel{padding:25px 16px 20px}.lx-care-panel>p{font-size:14px;margin-bottom:20px}.lx-care-cards{gap:10px}.lx-care-cards>button{grid-template-columns:42px minmax(0,1fr);grid-template-rows:auto auto;column-gap:9px;min-height:104px;padding:11px 9px;border-radius:15px}.lx-care-cards>button>span{width:38px;height:38px}.lx-care-cards>button>span svg{width:21px;height:21px}.lx-care-cards>button>strong{font-size:14px}.lx-care-cards>button>small{font-size:11px}.lx-care-cards>button>svg{position:absolute;right:10px;bottom:10px;width:16px;height:16px}.lx-care-cards>button>strong,.lx-care-cards>button>small{padding-right:3px}}
   @media(max-width:360px){.lx-care-panel h2{font-size:23px}.lx-care-cards{grid-template-columns:1fr}.lx-care-cards>button{min-height:104px;grid-template-columns:48px minmax(0,1fr) 18px;padding:14px}.lx-care-cards>button>span{width:46px;height:46px}.lx-care-cards>button>svg{position:static;grid-column:3;grid-row:1/3}}
  `}</style>
  <footer className="lx-approved-footer" id="footer">
   <div className="lx-approved-footer-inner">
    <div className="lx-approved-footer-brand"><img src="/logifyx-official.png" alt="LogifyX"/><p>Digital Solutions, Made Easy.</p></div>
    <div className="lx-approved-footer-columns">
     <nav aria-label="Services"><b>SERVICES</b><a href="#lx-services">All Services</a><a href="#shop">Marketplace</a><a href="#shop">Featured Offers</a></nav>
     <nav aria-label="Company"><b>COMPANY</b><a href="#about">About LogifyX</a><a href="#footer">Contact</a></nav>
     <nav aria-label="Support"><b>SUPPORT</b><a href="#lx-faq">FAQs</a><a href="#footer">Help Centre</a></nav>
     <nav aria-label="Policies"><b>POLICIES</b><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refund">Refund Policy</a></nav>
    </div>
    <div className="lx-approved-social"><b>FOLLOW US</b>{socialLinks.filter(x=>x&&x.enabled!==false&&/^https:\/\//i.test(String(x.url||''))).map(x=>{const label=String(x.label||'').toLowerCase();const Icon=label.includes('instagram')?Instagram:label.includes('facebook')?Facebook:label.includes('youtube')?Youtube:null;return <a className="lx-social-icon" aria-label={x.label} title={x.label} key={x.id||x.url} href={x.url} target="_blank" rel="noopener noreferrer">{Icon?<Icon size={17} strokeWidth={1.8}/>:<span className="lx-social-x">𝕏</span>}</a>})}</div>
    <div className="lx-approved-copyright">© 2026 LogifyX. All rights reserved.</div>
   </div>
  </footer>
 </div>;
}
