import { OptionCard, PageHeader } from '../../../components/common/UI';

export default function IndexesHomePage({ navigate }) {
  return <>
    <PageHeader title="Búsquedas por índices" description="Construye índices de un nivel o multinivel, primarios o secundarios." />
    <section className="option-grid option-grid--two">
      <OptionCard icon="▥" title="Índice de un nivel" onClick={() => navigate('/busquedas/indices/un-nivel')} />
      <OptionCard icon="▤" title="Índice multinivel" onClick={() => navigate('/busquedas/indices/multinivel')} />
    </section>
  </>;
}
