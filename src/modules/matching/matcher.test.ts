import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRequestToInventory } from './matcher.ts';
import type { InventoryItem, PurchaseRequest } from '../../types/domain.ts';

const request: PurchaseRequest = {
  id: 'req',
  buyerId: 'buyer',
  buyerName: 'Buyer',
  buyerRole: 'PRIVATE_CUSTOMER',
  partName: 'لنت ترمز',
  categoryId: 'cat',
  oemCode: 'OEM-123',
  quantity: 2,
  city: 'تهران',
  urgency: 'NORMAL',
  isCorporateRfq: false,
  status: 'OPEN',
  createdAt: 1,
  updatedAt: 1,
};

const item: InventoryItem = {
  id: 'inv',
  sellerId: 'seller',
  partName: 'لنت ترمز',
  sku: 'SKU-123',
  oemCode: 'OEM-123',
  stockQty: 5,
  retailPrice: 100,
  createdAt: 1,
  updatedAt: 1,
};

test('matches request to inventory using OEM and available quantity', () => {
  const matches = matchRequestToInventory(request, [item]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].score, 80);
});

test('rejects inventory below requested quantity', () => {
  const matches = matchRequestToInventory(request, [{ ...item, stockQty: 1 }]);
  assert.equal(matches.length, 0);
});
