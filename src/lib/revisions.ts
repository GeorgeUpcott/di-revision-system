/**
 * revisions.ts
 * Utilities for managing revision codes and state transitions.
 * 
 * Revision sequence: P1 (preliminary) → A → B → C → ... → Z → AA → AB ...
 */

import type { Revision, RevisionStatus } from './types';

/**
 * Generate the next revision code given the list of existing codes.
 * P1 is always first, then A, B, C ... Z, AA, AB ...
 */
export function nextRevCode(existingCodes: string[]): string {
  if (existingCodes.length === 0) return 'P1';
  
  // Filter out P-codes and find the highest letter revision
  const letterCodes = existingCodes.filter(c => !c.startsWith('P'));
  
  if (letterCodes.length === 0) return 'A';
  
  // Sort and get the last one
  const sorted = [...letterCodes].sort((a, b) => {
    if (a.length !== b.length) return a.length - b.length;
    return a.localeCompare(b);
  });
  
  const last = sorted[sorted.length - 1];
  return incrementCode(last);
}

function incrementCode(code: string): string {
  const chars = code.split('');
  let i = chars.length - 1;
  
  while (i >= 0) {
    if (chars[i] < 'Z') {
      chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
      return chars.join('');
    }
    chars[i] = 'A';
    i--;
  }
  
  // Overflow: A→B→...→Z→AA
  return 'A' + chars.join('');
}

/**
 * Get the status badge color for display
 */
export function revStatusColor(status: RevisionStatus): string {
  switch (status) {
    case 'draft': return 'bg-purple-100 text-purple-800';
    case 'issued': return 'bg-green-100 text-green-800';
    case 'archived': return 'bg-gray-100 text-gray-500';
  }
}

/**
 * Get the allowed next statuses from current status
 */
export function allowedTransitions(status: RevisionStatus): RevisionStatus[] {
  switch (status) {
    case 'draft': return ['issued'];
    case 'issued': return ['archived'];
    case 'archived': return [];
  }
}

/**
 * Sort revisions in logical order (P1, A, B, C ...)
 */
export function sortRevisions(revisions: Revision[]): Revision[] {
  return [...revisions].sort((a, b) => {
    const ai = revisionIndex(a.rev_code);
    const bi = revisionIndex(b.rev_code);
    return ai - bi;
  });
}

function revisionIndex(code: string): number {
  if (code.startsWith('P')) return -1000 + parseInt(code.slice(1), 10);
  // Convert letter code to number: A=0, B=1, ... Z=25, AA=26 ...
  let n = 0;
  for (const c of code) {
    n = n * 26 + (c.charCodeAt(0) - 64);
  }
  return n;
}

/**
 * Generate a diff summary between two BOM snapshots
 */
export function diffBoms(
  oldBom: { bill_of_materials?: { description: string; part_number?: string; quantity?: number }[] } | null,
  newBom: { bill_of_materials?: { description: string; part_number?: string; quantity?: number }[] } | null
): { added: string[]; removed: string[]; changed: string[] } {
  const oldItems = oldBom?.bill_of_materials || [];
  const newItems = newBom?.bill_of_materials || [];

  const oldMap = new Map(oldItems.map(i => [i.part_number || i.description, i]));
  const newMap = new Map(newItems.map(i => [i.part_number || i.description, i]));

  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];

  for (const [key, item] of newMap) {
    if (!oldMap.has(key)) {
      added.push(item.description);
    } else {
      const old = oldMap.get(key)!;
      if (old.quantity !== item.quantity) {
        changed.push(`${item.description} (qty: ${old.quantity} → ${item.quantity})`);
      }
    }
  }

  for (const [key, item] of oldMap) {
    if (!newMap.has(key)) {
      removed.push(item.description);
    }
  }

  return { added, removed, changed };
}
