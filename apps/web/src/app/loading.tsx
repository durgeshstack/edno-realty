import { EdnoLoader } from '@/components/common/edno-loader';

export default function GlobalLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-background">
      <EdnoLoader size="lg" label="Loading..." />
    </div>
  );
}
