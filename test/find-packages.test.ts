import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findPackages } from '../src/page/find-packages.ts'

const names = ['react-dom', 'preact', 'react', '@types/react', '@babel/core', 'core-js', 'x.y']
const search = (query: string) => findPackages(names, query, 5).map((index) => names[index])

test('puts the exact name first, then names that start with the text, then the rest', () => {
  assert.deepEqual(search('react'), ['react', 'react-dom', '@types/react', 'preact'])
})

test('treats the part after a scope as a start', () => {
  assert.deepEqual(search('core'), ['@babel/core', 'core-js'])
  assert.deepEqual(search('@babel/'), ['@babel/core'])
})

test('ignores case and spaces around the text', () => {
  assert.deepEqual(search('  React-DOM '), ['react-dom'])
})

test('reads odd characters as plain text', () => {
  assert.deepEqual(search('x.y'), ['x.y'])
  assert.deepEqual(search('.*'), [])
  assert.deepEqual(search('['), [])
})

test('finds nothing for empty text or a missing name, and respects the limit', () => {
  assert.deepEqual(search('   '), [])
  assert.deepEqual(search('no-such-package'), [])
  assert.equal(findPackages(names, 'r', 2).length, 2)
})
