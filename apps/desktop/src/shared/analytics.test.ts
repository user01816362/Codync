import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maySendSetupFailure } from './analytics.ts'

test('host setup failures never send telemetry', () => {
  assert.equal(maySendSetupFailure(true, true), false)
  assert.equal(maySendSetupFailure(undefined, false), false, 'a first install is private too')
  assert.equal(maySendSetupFailure(false, false), false)
  assert.equal(maySendSetupFailure(false, true), false)
  assert.equal(maySendSetupFailure(undefined, true), false, 'an older app never kept the host’s setting')
})
