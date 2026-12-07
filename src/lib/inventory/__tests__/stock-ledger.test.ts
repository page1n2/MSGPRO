import { describe, expect, it } from 'vitest';
import {
  StockPostingError,
  StockPostingInput,
  validateStockPostingInput,
} from '../stock-ledger';

const validInput = (): StockPostingInput => ({
  documentNumber: 'OPEN-2026-000001',
  documentType: 'OPENING',
  idempotencyKey: 'opening:inventory:1',
  createdById: 'user-1',
  lines: [{
    lineNumber: 1,
    partId: 'part-1',
    quantity: 10,
    unit: 'PCS',
    toWarehouseId: 'warehouse-1',
    toLocationCode: 'MAIN',
    lotNumber: 'LOT-001',
  }],
});

describe('validateStockPostingInput', () => {
  it('accepts a valid receipt/opening line', () => {
    expect(() => validateStockPostingInput(validInput())).not.toThrow();
  });

  it('rejects an empty document', () => {
    const input = validInput();
    input.lines = [];
    expect(() => validateStockPostingInput(input)).toThrowError(StockPostingError);
  });

  it('rejects duplicate line numbers', () => {
    const input = validInput();
    input.lines.push({ ...input.lines[0] });
    expect(() => validateStockPostingInput(input)).toThrow(/unique positive integers/);
  });

  it('rejects non-integer or non-positive quantities', () => {
    for (const quantity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      const input = validInput();
      input.lines[0].quantity = quantity;
      expect(() => validateStockPostingInput(input)).toThrow(/positive safe integer/);
    }
  });

  it('requires a source or destination', () => {
    const input = validInput();
    input.lines[0].toWarehouseId = null;
    expect(() => validateStockPostingInput(input)).toThrow(/source or destination/);
  });

  it('rejects a no-op transfer', () => {
    const input = validInput();
    input.lines[0].fromWarehouseId = 'warehouse-1';
    input.lines[0].fromLocationCode = 'MAIN';
    expect(() => validateStockPostingInput(input)).toThrow(/does not change warehouse or location/);
  });

  it('accepts an approved-style ADD adjustment line', () => {
    const input = validInput();
    input.documentType = 'ADJUSTMENT';
    input.lines[0].reasonCode = 'ADD';
    expect(() => validateStockPostingInput(input)).not.toThrow();
  });

  it('accepts an approved-style SUBTRACT adjustment line', () => {
    const input = validInput();
    input.documentType = 'ADJUSTMENT';
    input.lines[0].fromWarehouseId = input.lines[0].toWarehouseId;
    input.lines[0].fromLocationCode = input.lines[0].toLocationCode;
    input.lines[0].toWarehouseId = null;
    input.lines[0].toLocationCode = null;
    input.lines[0].reasonCode = 'SUBTRACT';
    expect(() => validateStockPostingInput(input)).not.toThrow();
  });
});
