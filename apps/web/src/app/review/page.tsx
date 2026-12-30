import { Suspense } from 'react';
import { LoadingState } from '@/components/common/states';
import { ReviewSubmitPage } from '@/features/reviews/review-submit-page';

export default function ReviewPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading review form..." />}>
      <ReviewSubmitPage />
    </Suspense>
  );
}
