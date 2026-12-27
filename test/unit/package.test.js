import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import WasabiDefault, {
  WasabiClient,
  WasabiRpcError
} from 'wasabi-api-node'

describe('Package exports', function () {
  it('exports the same WasabiClient constructor by default and by name', function () {
    assert.equal(WasabiDefault, WasabiClient)
  })

  it('accepts one options object and exposes the documented client methods', function () {
    const client = new WasabiClient({
      rpcUrl: 'http://127.0.0.1:37128/',
      rpcUsername: 'rpc-user',
      rpcPassword: 'rpc-password'
    })

    assert.equal(typeof client.getStatus, 'function')
    assert.equal(typeof client.wallet, 'function')
    assert.equal(typeof client.call, 'function')
    assert.equal(typeof WasabiRpcError, 'function')
  })
})
