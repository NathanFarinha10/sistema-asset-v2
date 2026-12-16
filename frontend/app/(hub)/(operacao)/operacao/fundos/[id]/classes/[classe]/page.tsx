import { redirect } from 'next/navigation';

/** A subclasse abre na Carteira do fundo, com a subclasse escolhida. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; classe: string }>;
}) {
  const { id, classe } = await params;
  redirect(`/operacao/fundos/${id}/carteira?classe=${encodeURIComponent(classe)}`);
}
