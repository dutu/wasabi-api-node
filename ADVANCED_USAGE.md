# Advanced usage

## SOCKS5 proxy

Set `proxyUrl` to route Wasabi RPC requests through a SOCKS5 proxy, including Tor:

```js
import { WasabiClient } from 'wasabi-api-node'

const client = new WasabiClient({
  rpcUrl: 'http://exampleonionaddress.onion/',
  rpcUsername: process.env.WASABI_RPC_USERNAME,
  rpcPassword: process.env.WASABI_RPC_PASSWORD,
  proxyUrl: 'socks5h://127.0.0.1:9050'
})
```

Both `socks5://` and `socks5h://` pass destination hostnames to the proxy for resolution. The client does not resolve `.onion` or other destination names locally. If the proxy connection fails, the request rejects without falling back to a direct connection.

A proxy URL requires a host and explicit port. It cannot contain a path, query or fragment. For proxy authentication, include URL-encoded credentials:

```text
socks5h://username:password@127.0.0.1:9050
```

Proxy credentials are independent from the Wasabi HTTP Basic Authentication credentials.

### Connection pooling

By default, each proxied request uses its own dispatcher and closes the tunnel after the response body is read, including after errors. Enable `proxyPooling` to reuse proxy connections:

```js
const client = new WasabiClient({
  rpcUrl: 'http://exampleonionaddress.onion/',
  rpcUsername: process.env.WASABI_RPC_USERNAME,
  rpcPassword: process.env.WASABI_RPC_PASSWORD,
  proxyUrl: 'socks5h://127.0.0.1:9050',
  proxyPooling: true
})

try {
  await client.getStatus()
  await client.wallet('Savings').getWalletInfo()
} finally {
  await client.close()
}
```

An owned pool reuses connections when Wasabi permits keep-alive. A closed or failed tunnel is replaced for a later call; failed RPC requests are never retried automatically.

`close()` waits for requests accepted before it was called, releases the owned pool and rejects later calls with `WasabiTransportError`. It can be called repeatedly and returns the same Promise. Pooling must use `proxyUrl`; it cannot be combined with a caller-owned `dispatcher`.

For Wasabi onion service setup, see the [official onion-service guide](https://docs.wasabiwallet.io/using-wasabi/RPC.html#expose-the-rpc-server-as-an-onion-service).

## Custom TLS and dispatchers

Pass a caller-owned [Undici dispatcher](https://github.com/nodejs/undici/blob/main/docs/docs/api/Dispatcher.md) to configure TLS for one client without changing global Node.js settings.

```js
import { readFileSync } from 'node:fs'
import { Agent } from 'undici'
import { WasabiClient } from 'wasabi-api-node'

const dispatcher = new Agent({
  connect: {
    ca: readFileSync('./private-ca.pem')
  }
})

const client = new WasabiClient({
  rpcUrl: 'https://rpc.example.com/wasabi/',
  rpcUsername: process.env.WASABI_RPC_USERNAME,
  rpcPassword: process.env.WASABI_RPC_PASSWORD,
  dispatcher
})

try {
  console.log((await client.getStatus()).result)
} finally {
  await dispatcher.close()
}
```

Install `undici` as a direct dependency in an application that imports a dispatcher.

For mutual TLS, also set `cert` and `key` in the dispatcher's connection options. Certificate and hostname verification remain enabled by default.

The dispatcher is shared by all root and wallet requests from that client and may also be shared between clients. The caller owns it: the library never closes or destroys it, including after request failures. Client timeouts still apply. A dispatcher cannot be combined with `proxyUrl`; configure any required proxy agent inside the dispatcher instead.

See the [README](./README.md) for configuration and error handling.
