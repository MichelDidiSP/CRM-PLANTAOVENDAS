import { lazy, Suspense } from 'react';
import App from './App';
const CorporateModule = lazy(() => import('./modules/corporate/CorporateModule'));
export default function RootApp() {
  if (window.location.pathname.replace(/\/$/,'') === '/corporativo') {
    return <Suspense fallback={<p role="status">Carregando área corporativa…</p>}><CorporateModule/></Suspense>;
  }
  return <><App/><a href="/corporativo" className="fixed bottom-3 right-3 z-30 rounded border border-blue-900 bg-blue-700 px-3 py-2 text-sm font-semibold text-white focus:outline focus:outline-2 focus:outline-yellow-400">Área Corporativa</a></>;
}
