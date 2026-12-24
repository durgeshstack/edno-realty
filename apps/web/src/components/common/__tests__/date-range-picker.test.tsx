import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DateRangePicker } from '../date-range-picker';

describe('DateRangePicker', () => {
  it('renders formatted range and clears via clear icon', () => {
    const onChange = vi.fn();
    render(<DateRangePicker from="2026-12-01" to="2026-12-24" onChange={onChange} />);

    expect(screen.getByText('01 Dec 2026 – 24 Dec 2026')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Clear date range'));
    expect(onChange).toHaveBeenCalledWith({ from: '', to: '' });
  });
});
