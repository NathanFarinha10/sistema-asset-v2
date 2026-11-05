import { redirect } from 'next/navigation';

/** A classe abre na Carteira do fundo, com a classe escolhida. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; classe: string }>;
}) {
  const { id, classe } = await params;
  redirect(`/operacao/fundos/${id}/carteira?classe=${encodeURIComponent(classe)}`);
}
