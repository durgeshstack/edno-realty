import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  FeedbackModal,
  feedbackModal,
  GlobalFeedbackModal,
  showFeedbackFromNotice,
  useFeedbackModalStore,
} from '../feedback-modal';

describe('FeedbackModal reusable popup component', () => {
  it('renders error modal with reference code and Retry action', async () => {
    const onRetry = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <FeedbackModal
        open
        onOpenChange={onOpenChange}
        variant="error"
        title="Action Failed"
        description="Network timeout."
        referenceCode="ERR_TIMEOUT_408"
        onPrimary={onRetry}
      />,
    );

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Action Failed')).toBeInTheDocument();
    expect(screen.getByText('ERR_TIMEOUT_408')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
  });

  it('renders success modal with badge and Done button', () => {
    const onOpenChange = vi.fn();

    render(
      <FeedbackModal
        open
        onOpenChange={onOpenChange}
        variant="success"
        title="Lead Assigned"
        description="Routed to call center queue."
        badgeLabel="Routed & Logged"
        timestamp="Dec 25, 2026 • 15:45 UTC"
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Lead Assigned')).toBeInTheDocument();
    expect(screen.getByText('Routed & Logged')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('gates warning primary button until confirmation checkbox is checked', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <FeedbackModal
        open
        onOpenChange={onOpenChange}
        variant="warning"
        title="Duplicate Lead Detected"
        description="A matching record already exists."
        confirmCheckboxLabel="I confirm this is a distinct inquiry"
        onPrimary={onConfirm}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: 'Submit for Review' });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });

  it('supports imperative feedbackModal helpers via GlobalFeedbackModal', async () => {
    render(<GlobalFeedbackModal />);

    feedbackModal.success({
      title: 'Saved Successfully',
      description: 'Changes persisted.',
      badgeLabel: 'Synced',
    });

    await waitFor(() => {
      expect(screen.getByText('Saved Successfully')).toBeInTheDocument();
    });

    feedbackModal.close();
    await waitFor(() => {
      expect(useFeedbackModalStore.getState().open).toBe(false);
    });
  });

  it('infers error, warning, and success modals from notice messages', () => {
    showFeedbackFromNotice('Failed to save changes');
    expect(useFeedbackModalStore.getState().options?.variant).toBe('error');

    showFeedbackFromNotice('Duplicate lead pending review');
    expect(useFeedbackModalStore.getState().options?.variant).toBe('warning');

    showFeedbackFromNotice('Employee invited successfully');
    expect(useFeedbackModalStore.getState().options?.variant).toBe('success');

    feedbackModal.close();
    showFeedbackFromNotice('Dashboard data refreshed');
    expect(useFeedbackModalStore.getState().open).toBe(false);
  });
});
