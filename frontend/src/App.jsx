import { useEffect, useState } from 'react';
import Layout from './components/layout/Layout';
import HomePage from './pages/Home/HomePage';
import SearchesHomePage from './pages/Searches/SearchesHome/SearchesHomePage';
import InternalPage from './pages/Searches/Internal/InternalPage';
import AlgorithmPage from './pages/Searches/Internal/AlgorithmPage';
import HashPage from './pages/Searches/Internal/HashPage';
import ResiduesPage from './pages/Searches/Internal/ResiduesPage';
import ExternalPage from './pages/Searches/SearchesHome/External/ExternalPage';
import SequentialMenuPage from './pages/Searches/External/SequentialMenuPage';
import SequentialBlocksPage from './pages/Searches/External/SequentialBlocksPage';
import SequentialIndexPage from './pages/Searches/External/SequentialIndexPage';
import BinaryFilePage from './pages/Searches/External/BinaryFilePage';
import FuncHashPage from './pages/Searches/External/FuncHashPage';
import DynamicPage from './pages/Searches/External/DynamicPage';
import IndexesHomePage from './pages/Searches/Indexes/IndexesHomePage';
import IndexSearchPage from './pages/Searches/Indexes/IndexSearchPage';
import GraphsPage from './pages/Graphs/GraphsPage';
import TreesAsGraphsPage from './pages/Graphs/TreesAsGraphsPage';
import AlgorithmsPage from './pages/Graphs/AlgorithmsPage';
import MatricesPage from './pages/Graphs/MatricesPage';
import ColoringPage from './pages/Graphs/ColoringPage';
import SetsPage from './pages/Graphs/SetsPage';
import GraphsHomePage from './pages/Graphs/GraphsHomePage';
import { GraphProvider } from './context/GraphContext';
import { useMainGraph } from './context/GraphContext';
import { Button } from './components/common/UI';

function GraphModuleGate({ children, navigate }) {
  const { graph } = useMainGraph();
  if (graph) return children;
  return <section className="panel graph-empty"><h2>Primero crea el grafo principal</h2><p>Los módulos de Grafos usan la estructura compartida que defines en la pantalla inicial.</p><Button onClick={() => navigate('/grafos')}>Crear grafo principal</Button></section>;
}

// Cada algoritmo se envuelve en un componente propio para que React monte/desmonte
// instancias independientes al navegar. Esto evita que Secuencial y Binaria compartan
// estado (nunca deben ocupar el mismo slot del árbol). La lógica interna es la misma.
function SequentialAlgorithmPage() { return <AlgorithmPage type="sequential" />; }
function BinaryAlgorithmPage() { return <AlgorithmPage type="binary" />; }

function resolvePage(path, navigate) {
  if (path === '/') return <HomePage navigate={navigate} />;
  if (path === '/busquedas') return <SearchesHomePage navigate={navigate} />;
  if (path === '/busquedas/interna') return <InternalPage navigate={navigate} />;
  if (path === '/busquedas/interna/secuencial') return <SequentialAlgorithmPage />;
  if (path === '/busquedas/interna/binaria') return <BinaryAlgorithmPage />;
  if (path === '/busquedas/interna/hash') return <HashPage />;
  if (path === '/busquedas/interna/residuos') return <ResiduesPage />;
  if (path === '/busquedas/externa') return <ExternalPage navigate={navigate} />;
  if (path === '/busquedas/externa/secuencial') return <SequentialMenuPage navigate={navigate} />;
  if (path === '/busquedas/externa/secuencial/bloques') return <SequentialBlocksPage />;
  if (path === '/busquedas/externa/secuencial/indices') return <SequentialIndexPage />;
  if (path === '/busquedas/externa/binaria') return <BinaryFilePage />;
  if (path === '/busquedas/externa/hash') return <FuncHashPage />;
  if (path === '/busquedas/externa/dinamicas') return <DynamicPage />;
  if (path === '/busquedas/indices') return <IndexesHomePage navigate={navigate} />;
  if (path === '/busquedas/indices/un-nivel') return <IndexSearchPage mode="one" />;
  if (path === '/busquedas/indices/multinivel') return <IndexSearchPage mode="multi" />;
  if (path === '/grafos') return <GraphsHomePage navigate={navigate} />;
  if (path === '/busquedas/grafos/operaciones') return <GraphModuleGate navigate={navigate}><GraphsPage /></GraphModuleGate>;
  if (path === '/busquedas/grafos/arboles') return <GraphModuleGate navigate={navigate}><TreesAsGraphsPage /></GraphModuleGate>;
  if (path === '/busquedas/grafos/algoritmos') return <GraphModuleGate navigate={navigate}><AlgorithmsPage /></GraphModuleGate>;
  if (path === '/busquedas/grafos/matrices') return <GraphModuleGate navigate={navigate}><MatricesPage /></GraphModuleGate>;
  if (path === '/busquedas/grafos/coloreado') return <GraphModuleGate navigate={navigate}><ColoringPage /></GraphModuleGate>;
  if (path === '/busquedas/grafos/conjuntos') return <GraphModuleGate navigate={navigate}><SetsPage /></GraphModuleGate>;
  return <HomePage navigate={navigate} />;
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const navigate = (to) => { window.history.pushState({}, '', to); setPath(to); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  useEffect(() => { const onPop = () => setPath(window.location.pathname); window.addEventListener('popstate', onPop); return () => window.removeEventListener('popstate', onPop); }, []);
  return <GraphProvider><Layout navigate={navigate} path={path}>{resolvePage(path, navigate)}</Layout></GraphProvider>;
}
