import { renderDraftRoute, type CatchAllProps } from '@/app/(hub)/_components/renderDraftRoute';

export default function Page(props: CatchAllProps) {
  return renderDraftRoute('/oportunidades', props);
}
