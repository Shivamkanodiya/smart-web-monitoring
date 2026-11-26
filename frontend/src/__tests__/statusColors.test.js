import { describe, it, expect } from 'vitest';
import {
  getStatusColor,
  getStatusBg,
  getStatusLabel,
  getStatusClass,
} from '../utils/statusColors';

describe('getStatusColor', () => {
  it('UP → green', ()          => expect(getStatusColor('UP')).toBe('var(--green)'));
  it('DOWN → red', ()          => expect(getStatusColor('DOWN')).toBe('var(--red)'));
  it('DEGRADED → amber', ()    => expect(getStatusColor('DEGRADED')).toBe('var(--amber)'));
  it('MAINTENANCE → blue', ()  => expect(getStatusColor('MAINTENANCE')).toBe('var(--blue)'));
  it('PAUSED → gray', ()       => expect(getStatusColor('PAUSED')).toBe('var(--gray)'));
  it('unknown → gray', ()      => expect(getStatusColor('UNKNOWN')).toBe('var(--gray)'));
  it('null → gray', ()         => expect(getStatusColor(null)).toBe('var(--gray)'));
  it('lowercase accepted', ()  => expect(getStatusColor('up')).toBe('var(--green)'));
});

describe('getStatusBg', () => {
  it('UP → green-tint', ()     => expect(getStatusBg('UP')).toBe('var(--green-tint)'));
  it('DOWN → red-tint', ()     => expect(getStatusBg('DOWN')).toBe('var(--red-tint)'));
  it('DEGRADED → amber-tint',()=> expect(getStatusBg('DEGRADED')).toBe('var(--amber-tint)'));
});

describe('getStatusLabel', () => {
  it('UP → UP', ()             => expect(getStatusLabel('UP')).toBe('UP'));
  it('DOWN → DOWN', ()         => expect(getStatusLabel('DOWN')).toBe('DOWN'));
  it('null → UNKNOWN', ()      => expect(getStatusLabel(null)).toBe('UNKNOWN'));
});

describe('getStatusClass', () => {
  it('UP → up', ()             => expect(getStatusClass('UP')).toBe('up'));
  it('DOWN → down', ()         => expect(getStatusClass('DOWN')).toBe('down'));
  it('MAINTENANCE → maintenance', () => expect(getStatusClass('MAINTENANCE')).toBe('maintenance'));
  it('unknown → pending', ()   => expect(getStatusClass('XYZ')).toBe('pending'));
});
