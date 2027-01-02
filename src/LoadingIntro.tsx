import { useEffect, useRef, useState } from 'react';
import './LoadingIntro.css';

function DeliveryScene() {
  return (
    <svg className="lx-loader-scene" viewBox="0 0 620 300" role="img" aria-label="A LogifyX delivery man pushing a cart of social media icons">
      <defs>
        <linearGradient id="lx-shirt" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#173b70"/><stop offset="1" stopColor="#071a38"/></linearGradient>
        <linearGradient id="lx-gold" x1="0" x2="1"><stop stopColor="#ffe28a"/><stop offset=".5" stopColor="#d6a52b"/><stop offset="1" stopColor="#f9d76b"/></linearGradient>
        <linearGradient id="lx-skin" x1="0" x2="1"><stop stopColor="#9b5738"/><stop offset="1" stopColor="#60331f"/></linearGradient>
        <linearGradient id="lx-cart" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#244a7b"/><stop offset="1" stopColor="#071a35"/></linearGradient>
        <linearGradient id="lx-insta" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#ffb52e"/><stop offset=".48" stopColor="#ed397a"/><stop offset="1" stopColor="#7650d7"/></linearGradient>
        <filter id="lx-shadow"><feGaussianBlur stdDeviation="5"/></filter>
      </defs>
      <ellipse cx="315" cy="266" rx="190" ry="12" fill="#0a1931" opacity=".12" filter="url(#lx-shadow)"/>
      <g className="lx-loader-unit">
      <g className="lx-loader-motion-lines" stroke="#d5a52b" strokeWidth="4" strokeLinecap="round" opacity=".6"><path d="M185 103h24M172 130h36M190 158h22"/></g>
      <g className="lx-loader-person">
        <g className="lx-loader-backpack"><path d="M248 104q-18 4-22 24l-3 50q2 12 16 10l27-5 3-65q-3-15-21-14z" fill="#102b52" stroke="#d6ad48" strokeWidth="3"/><path d="M233 133q16-8 30 0v35q-15 8-30 0z" fill="#183e70"/><text x="247" y="156" textAnchor="middle" fill="#f8d46b" fontSize="8" fontWeight="900">LOGIFYX</text></g>
        <g className="lx-loader-legs"><path d="M267 193l-5 42 13 18 22-2-8-14 7-42z" fill="#10213b"/><path d="M292 245q-8 9-3 16l35 1q8-5-1-11l-17-9z" fill="#fff" stroke="#d8dce3" strokeWidth="2"/><path d="M292 196l13 38 18 12 17-8-14-13-7-37z" fill="#18355c"/><path d="M321 239q-3 11 5 14l31-1q8-6-3-12l-14-8z" fill="#fff" stroke="#d8dce3" strokeWidth="2"/></g>
        <path d="M257 107q17-12 39 0l17 65q-28 20-63 0l-9-43q1-14 16-22z" fill="url(#lx-shirt)" stroke="#d7ad4b" strokeWidth="2"/>
        <path d="M267 108l11 13 10-13 8 7-13 15h-11l-13-15z" fill="url(#lx-gold)"/>
        <path d="M266 143h32" stroke="#d5ad4a" strokeWidth="2"/><text x="285" y="159" textAnchor="middle" fill="#ffdc72" fontSize="9" fontWeight="900" letterSpacing=".5">LOGIFYX</text>
        <path d="M270 88q0-26 23-26t25 26l-3 23q-18 15-37 0z" fill="url(#lx-skin)"/>
        <path d="M264 82q3-28 31-27 22 2 27 24l-10 3q-17-10-39 0z" fill="#111f36"/>
        <path d="M257 81q24-18 64-2l-2 8q-29-8-62 3z" fill="#0a1b36" stroke="#d8ad4b" strokeWidth="2"/>
        <text x="289" y="80" textAnchor="middle" fill="#f6d46e" fontSize="6" fontWeight="900">LOGIFYX</text>
        <path d="M271 96q15 12 31 0" stroke="#4b261b" strokeWidth="2" fill="none"/>
        <g className="lx-loader-arm"><path d="M302 120q18 2 31 24l22 17-7 12-30-19-18-22z" fill="url(#lx-shirt)"/><path d="M351 158l13 7-7 11-13-7z" fill="url(#lx-skin)"/></g>
      </g>
      <g className="lx-loader-cart">
        <path d="M357 159l23 0 27 75q2 6 10 6h120" fill="none" stroke="url(#lx-gold)" strokeWidth="8" strokeLinecap="round"/>
        <path d="M388 174h135l-18 65H410z" fill="url(#lx-cart)" stroke="#d8ae4a" strokeWidth="4"/>
        <path d="M398 190h118M404 210h108" stroke="#45668d" strokeWidth="2" opacity=".8"/>
        <g className="lx-loader-social lx-loader-facebook" transform="translate(409 103)"><circle r="27" fill="#1877f2" stroke="#fff" strokeWidth="3"/><path d="M5-18h-8q-8 0-8 9v6h-7v9h7v20h10V6h8l2-9h-10v-5q0-2 3-2h5z" fill="#fff"/></g>
        <g className="lx-loader-social lx-loader-instagram" transform="translate(464 91)"><rect x="-25" y="-25" width="50" height="50" rx="15" fill="url(#lx-insta)" stroke="#fff" strokeWidth="3"/><rect x="-14" y="-14" width="28" height="28" rx="9" fill="none" stroke="#fff" strokeWidth="4"/><circle r="7" fill="none" stroke="#fff" strokeWidth="4"/><circle cx="14" cy="-14" r="3" fill="#fff"/></g>
        <g className="lx-loader-social lx-loader-whatsapp" transform="translate(518 105)"><circle r="25" fill="#20c96b" stroke="#fff" strokeWidth="3"/><path d="M-14 14l3-8a17 17 0 1 1 7 7z" fill="#fff"/><path d="M-4-8q-4-2-5 3 1 8 11 12 5 1 6-4l-5-3-3 3q-4-2-5-5l2-2z" fill="#20b968"/></g>
        <g className="lx-loader-social lx-loader-x" transform="translate(464 151)"><circle r="23" fill="#050505" stroke="#fff" strokeWidth="3"/><path d="M-12-12h6l18 24h-6zM12-12L-6 12h-6z" fill="#fff"/></g>
        <g className="lx-loader-wheels"><circle cx="423" cy="251" r="16" fill="#0b1930" stroke="#d8ae4a" strokeWidth="5"/><circle cx="510" cy="251" r="16" fill="#0b1930" stroke="#d8ae4a" strokeWidth="5"/><circle cx="423" cy="251" r="4" fill="#fff"/><circle cx="510" cy="251" r="4" fill="#fff"/></g>
      </g>
      </g>
    </svg>
  );
}

export default function LoadingIntro() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const shouldShow = useRef<boolean | null>(null);

  useEffect(() => {
    if (shouldShow.current === null) {
      try {
        shouldShow.current = !sessionStorage.getItem('lx-loader-seen-v1');
        if (shouldShow.current) sessionStorage.setItem('lx-loader-seen-v1', '1');
      } catch { shouldShow.current = true; }
    }
    if (!shouldShow.current) return;
    setVisible(true);
    const started = Date.now();
    const tick = window.setInterval(() => {
      setProgress(Math.min(100, Math.round(((Date.now() - started) / 1800) * 100)));
    }, 35);
    const finish = () => {
      setProgress(100);
      setLeaving(true);
      window.setTimeout(() => setVisible(false), 250);
    };
    const finishTimer = window.setTimeout(finish, 1850);
    const fallbackTimer = window.setTimeout(finish, 3000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(finishTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  if (!visible) return null;
  return (
    <div className={`lx-loading-intro${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite" aria-label="Loading LogifyX">
      <div className="lx-loader-top-glow" />
      <img className="lx-loader-brand" src="/logifyx-official.png" alt="LogifyX" />
      <div className="lx-loader-stage"><DeliveryScene /></div>
      <div className="lx-loader-progress-copy"><span>Loading...</span><strong>{progress}%</strong></div>
      <div className="lx-loader-track"><span style={{ width: `${progress}%` }} /></div>
      <div className="lx-loader-benefits">
        <div><span className="lx-loader-benefit-icon">↗</span><b>Fast Delivery</b></div>
        <div><span className="lx-loader-benefit-icon lx-loader-esim">⌁</span><b>eSIM Ready</b></div>
        <div><span className="lx-loader-benefit-icon">✓</span><b>Secure &amp; Reliable</b></div>
      </div>
    </div>
  );
}
