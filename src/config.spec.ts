import { afterEach, describe, expect, it } from 'vitest';
import { config, configure, type NotifyConfig } from './config.js';

const defaults = structuredClone(config);

describe('configure', () => {
  afterEach(() => {
    configure(defaults);
  });

  it('has neutral defaults', () => {
    expect(config.closeLabel).toBe('Close the message');
    expect(config.clearAllLabel).toBe('Clear all');
    expect(config.clearAllFrom).toBe(3);
    expect(config.sequential).toBe(false);
    expect(config.injectCss).toBe(true);
    expect(config.repeats).toBe(false);
    expect(config.durations).toEqual({
      success: 5000,
      neutral: 5000,
      alert: 8000,
      error: 10_000,
    });
  });

  it('changes only the given values', () => {
    configure({ closeLabel: 'Fermer', durations: { error: 9000 } });
    expect(config.closeLabel).toBe('Fermer');
    expect(config.injectCss).toBe(true);
    expect(config.durations.error).toBe(9000);
    expect(config.durations.alert).toBe(8000);
    expect(config.durations.success).toBe(5000);
  });

  it('has the browser defaults for the UXP options', () => {
    expect(config.layer).toBe('popover');
    expect(config.compat).toBe('none');
    expect(config.buttons).toBe('button');
    expect(config.motion).toBe(true);
    expect(config).not.toHaveProperty('env');
  });

  it('sets the four with env uxp, an option beside it winning', () => {
    configure({ env: 'uxp', motion: true });
    expect(config.layer).toBe('fixed');
    expect(config.compat).toBe('uxp');
    expect(config.buttons).toBe('div');
    expect(config.motion).toBe(true);
    expect(config).not.toHaveProperty('env');
  });

  it('pollutes no prototype with options parsed from JSON', () => {
    configure(
      JSON.parse(
        '{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},' +
          '"durations":{"__proto__":{"polluted":3},"success":4000}}'
      ) as NotifyConfig
    );
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    // Nor do the settings inherit from what was given.
    expect((config as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(
      (config.durations as Record<string, unknown>)['polluted']
    ).toBeUndefined();
    expect(config.durations.success).toBe(4000);
  });
});
