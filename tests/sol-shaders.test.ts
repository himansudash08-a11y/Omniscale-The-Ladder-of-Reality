import { describe, it, expect } from 'vitest';
import { installDom, compileShader } from './harness';
installDom();

describe('Solar System observatory shaders compile', async () => {
  const { bakeMaterial, RECIPES } = await import('../src/sol/bake');
  it('texture baker (all recipes share one program)', () => {
    compileShader(bakeMaterial(), false, 'bake');
    expect(RECIPES.length).toBeGreaterThan(25);
  });
});
