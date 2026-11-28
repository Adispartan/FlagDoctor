import { describe, expect, it } from 'vitest';
import { classifyLayer } from './classifyLayer.js';

describe('classifyLayer', () => {
  it('prefers annotations/decorators over naming', () => {
    expect(classifyLayer('Weird', ['RestController'], 'src/Weird.java')).toBe('controller');
    expect(classifyLayer('Weird', ['Service'], 'src/Weird.java')).toBe('service');
    expect(classifyLayer('Weird', ['Repository'], 'src/Weird.java')).toBe('repository');
    expect(classifyLayer('Weird', ['Entity'], 'src/Weird.java')).toBe('model');
  });

  it('falls back to a name suffix when there is no annotation', () => {
    expect(classifyLayer('UserController', [], 'src/UserController.java')).toBe('controller');
    expect(classifyLayer('UserService', [], 'src/UserService.java')).toBe('service');
    expect(classifyLayer('UserRepository', [], 'src/UserRepository.java')).toBe('repository');
    expect(classifyLayer('UserEntity', [], 'src/UserEntity.java')).toBe('model');
  });

  it('falls back to a folder convention when name and annotations give no signal', () => {
    expect(classifyLayer('Foo', [], 'src/controllers/foo.ts')).toBe('controller');
    expect(classifyLayer('Foo', [], 'src/services/foo.ts')).toBe('service');
  });

  it('returns other when nothing matches', () => {
    expect(classifyLayer('Helper', [], 'src/utils/helper.ts')).toBe('other');
    expect(classifyLayer(null, [], 'src/utils/helper.ts')).toBe('other');
  });
});
