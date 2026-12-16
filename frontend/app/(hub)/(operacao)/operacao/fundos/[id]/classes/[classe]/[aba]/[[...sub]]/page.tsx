import { redirect } from 'next/navigation';

/** Enquanto a subclasse não tem página própria, cada aba dela abre a Carteira do fundo. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string; classe: string }>;
}) {
  const { id, classe } = await params;
  redirect(`/operacao/fundos/${id}/carteira?classe=${encodeURIComponent(classe)}`);
}
