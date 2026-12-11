import WebSocket from "ws";

/** Neon test connections use IPv4 because the test environment cannot reach Neon over IPv6. */
export class IPv4WebSocket extends WebSocket {
  constructor(address: string | URL) {
    super(address, { family: 4, handshakeTimeout: 15_000 });
  }
}
