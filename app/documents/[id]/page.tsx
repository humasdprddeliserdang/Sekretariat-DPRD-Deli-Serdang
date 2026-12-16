import DocumentDetailClient from "@/components/DocumentDetailClient";

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DocumentDetailClient documentId={decodeURIComponent(id)} />;
}
