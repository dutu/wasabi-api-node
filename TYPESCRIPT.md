# TypeScript

TypeScript declarations are included in the published package. `WasabiClient` supports both the default and named export.

RPC methods return complete JSON-RPC envelopes. Results default to `unknown` because Wasabi owns and validates the response schemas. Supply a result type to a named method or `call()` when the schema is known:

```ts
import WasabiClient from 'wasabi-api-node'
import type { WasabiWallet } from 'wasabi-api-node'

const client = new WasabiClient({
  rpcUrl: 'http://127.0.0.1:37128/',
  rpcUsername: 'rpc-user',
  rpcPassword: 'rpc-password'
})

const wallet: WasabiWallet<true> = client.wallet('My Wallet')
const response = await wallet.getWalletInfo<{ walletName: string }>()

console.log(response.result?.walletName)
```

`result` is optional because Wasabi may return a JSON-RPC envelope without it. Parameters are typed as `unknown` and forwarded to Wasabi for validation, as in JavaScript.

With `rejectRpcErrors: false`, or when the setting is a dynamic boolean, the return type includes JSON-RPC error envelopes. Check `response.error` before accessing `response.result`.

The package exports these additional types:

* `WasabiClientOptions`
* `WasabiRequestOptions`
* `WasabiRpcErrorDetails`
* `WasabiRpcErrorResponse`
* `WasabiRpcResponse`
* `WasabiRpcSuccessResponse`
* `WasabiWallet`

`WasabiWallet` is a type-only export. Create handles through `client.wallet()`.
