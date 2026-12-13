import { useEffect, useState } from 'react';
import Home from './pages/Home.jsx';
import PlayerPage from './pages/Player.jsx';
import HostPage from './pages/Host.jsx';
import { Snow } from './components/Art.jsx';

function parse() {
  const p = new URLSearchParams(location.search);
  const host = (p.get('anfitriao') || '').toUpperCase();
  const sala = (p.get('sala') || '').toUpperCase();
  if (host) return { page: 'host', code: host };
  if (sala) return { page: 'player', code: sala };
  return { page: 'home' };
}

export function navigate(url) {
  history.pushState(null, '', url || '/');
  window.dispatchEvent(new Event('navigate'));
  window.scrollTo(0, 0);
}

export default function App() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => setRoute(parse());
    window.addEventListener('popstate', on);
    window.addEventListener('navigate', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('navigate', on); };
  }, []);

  return (
    <>
      <Snow />
      {route.page === 'host' && <HostPage key={route.code} code={route.code} />}
      {route.page === 'player' && <PlayerPage key={route.code} code={route.code} />}
      {route.page === 'home' && <Home />}
    </>
  );
}
