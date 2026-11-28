/**
 * Jest setup: a clean localStorage and a quiet console for every test.
 */
import { jest } from '@jest/globals';

beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
    jest.restoreAllMocks();
});
