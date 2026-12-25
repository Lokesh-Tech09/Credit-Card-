'use client';

import { useState } from 'react';
import Link from 'next/link';

const LINKS = [
  { href: '/cards', label: 'Cards' },
  { href: '/my-cards', label: 'My Cards' },
  { href: '/compare', label: 'Compare' },
  { href: '/calculator', label: 'Cashback Calc' },
  { href: '/simulator', label: 'Credit Score' },
  { href: '/timing', label: 'Timing Intel' },
  { href: '/upgrade', label: 'Upgrade Pro' },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <nav className="topbar">
      <div className="topbar-left">
        <div className="logo-mark"></div>
        <div className="logo-word">
          <Link href="/" onClick={close}>STACKR<span>.</span></Link>
        </div>
      </div>
      <div className="topbar-center">CARD INTELLIGENCE PLATFORM</div>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={open}
        aria-controls="main-menu"
        onClick={() => setOpen(!open)}
      >
        {open ? 'Close' : 'Menu'}
      </button>
      <div id="main-menu" className={`topbar-right ${open ? 'open' : ''}`}>
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href} onClick={close}>{label}</Link>
        ))}
        <Link href="/profile" className="cta-pill nav-profile" onClick={close}>Profile / Login</Link>
      </div>
    </nav>
  );
}
