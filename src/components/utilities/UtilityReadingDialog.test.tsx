import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UtilityReadingDialog } from '@/components/utilities/UtilityReadingDialog';

const createUtilityReadingMock = vi.fn().mockResolvedValue('util-1');
const updateUtilityReadingMock = vi.fn().mockResolvedValue(undefined);
const archiveUtilityReadingMock = vi.fn().mockResolvedValue(undefined);
const deleteUtilityReadingMock = vi.fn().mockResolvedValue(undefined);

vi.mock('@/hooks/useUtilityReadings', () => ({
  useUtilityReadingActions: () => ({
    createUtilityReading: createUtilityReadingMock,
    updateUtilityReading: updateUtilityReadingMock,
    archiveUtilityReading: archiveUtilityReadingMock,
    deleteUtilityReading: deleteUtilityReadingMock,
  }),
}));

vi.mock('@/hooks/useCompanies', () => ({
  useCompanies: () => ({
    data: [{ id: 'co-power', name: 'City Power Co', serviceType: 'Utility' }],
  }),
}));

vi.mock('@/hooks/useProperty', () => ({
  useProperty: () => ({ id: 'prop-1', name: 'Main House' }),
}));

vi.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({
    entryCurrency: 'USD',
    displayCurrency: 'USD',
    format: (v: number) => `$${v.toFixed(2)}`,
    formatForDisplay: (v: string | number) => `$${Number(v).toFixed(2)}`,
  }),
}));

const handleReceiptChangeMock = vi.fn();
const handleChooseReceiptMock = vi.fn();
const uploadSelectedReceiptMock = vi.fn().mockResolvedValue(undefined);
const resetReceiptMock = vi.fn();
const receiptInputRefMock = { current: null };

vi.mock('@/hooks/useReceiptPicker', () => ({
  RECEIPT_FILE_ACCEPT: 'image/*,application/pdf',
  useReceiptPicker: () => ({
    receiptFile: null,
    isPickingReceipt: false,
    receiptInputRef: receiptInputRefMock,
    canUploadReceipt: true,
    handleReceiptChange: handleReceiptChangeMock,
    handleChooseReceipt: handleChooseReceiptMock,
    uploadSelectedReceipt: uploadSelectedReceiptMock,
    resetReceipt: resetReceiptMock,
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(),
}));

describe('UtilityReadingDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = () => undefined;
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = () => undefined;
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => undefined;
    }
  });

  it('auto-switches the default unit when changing utility type on create', async () => {
    render(<UtilityReadingDialog isOpen onClose={vi.fn()} />);

    const unitTrigger = screen.getByLabelText('Unit');
    expect(unitTrigger).toHaveTextContent('kWh');

    fireEvent.click(screen.getByLabelText('Utility Type'));
    fireEvent.click(await screen.findByRole('option', { name: 'Gas' }));
    expect(unitTrigger).toHaveTextContent('therms');

    fireEvent.click(screen.getByLabelText('Utility Type'));
    fireEvent.click(await screen.findByRole('option', { name: 'Water' }));
    expect(unitTrigger).toHaveTextContent('gal');
  });

  it('shows validation error when period end is before period start', async () => {
    render(<UtilityReadingDialog isOpen onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '12/15/2026' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '12/01/2026' } });
    fireEvent.change(screen.getByLabelText('Usage Amount'), { target: { value: '500' } });

    fireEvent.click(screen.getByRole('button', { name: 'Log Bill' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Billing period end date must be on or after the start date.',
    );
    expect(createUtilityReadingMock).not.toHaveBeenCalled();
  });

  it('submits a valid reading with bill amount and optional provider', async () => {
    const onClose = vi.fn();
    render(<UtilityReadingDialog isOpen onClose={onClose} />);

    fireEvent.click(screen.getByLabelText('Provider (optional)'));
    fireEvent.click(await screen.findByRole('option', { name: 'City Power Co' }));

    fireEvent.change(screen.getByLabelText('Start Date'), { target: { value: '11/01/2026' } });
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '12/01/2026' } });
    fireEvent.change(screen.getByLabelText('Usage Amount'), { target: { value: '900' } });
    fireEvent.change(screen.getByLabelText('Bill Amount (optional)'), { target: { value: '150.00' } });

    fireEvent.click(screen.getByRole('button', { name: 'Log Bill' }));

    await waitFor(() => {
      expect(createUtilityReadingMock).toHaveBeenCalledWith(
        expect.objectContaining({
          propertyId: 'prop-1',
          companyId: 'co-power',
          utilityType: 'electric',
          periodStart: '11/01/2026',
          periodEnd: '12/01/2026',
          usageAmount: 900,
          unit: 'kWh',
          billAmount: '150.00',
          currency: 'USD',
        }),
      );
    });
    expect(onClose).toHaveBeenCalled();
  });
});
