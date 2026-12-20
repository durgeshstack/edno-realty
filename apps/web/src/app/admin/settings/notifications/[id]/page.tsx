import { TemplateEditorPage } from '@/features/settings/components/template-editor-page';

export default async function TemplateEditorRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TemplateEditorPage encodedId={id} />;
}
