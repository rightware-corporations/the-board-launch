import { env } from "../../config/env.js";
import type { GatewayAdapter } from "./gateway.adapter.js";
import { MockGatewayAdapter } from "./mock-gateway.adapter.js";
import { VeroxGatewayAdapter } from "./verox-gateway.adapter.js";

export function createGatewayAdapter(): GatewayAdapter {
  switch (env.GATEWAY_PROVIDER) {
    case "mock":
      return new MockGatewayAdapter();

    case "verox":
      if (!env.GATEWAY_BASE_URL || !env.GATEWAY_API_KEY) {
        throw new Error("VEROX gateway is not fully configured.");
      }

      return new VeroxGatewayAdapter({
        baseUrl: env.GATEWAY_BASE_URL,
        apiKey: env.GATEWAY_API_KEY,
        requireHttpsRedirects: env.NODE_ENV === "production",
      });

    case "paysuite":
    case "gateway_rw":
      throw new Error(
        `Gateway provider "${env.GATEWAY_PROVIDER}" is configured but not implemented.`,
      );

    default: {
      const exhaustiveProvider: never = env.GATEWAY_PROVIDER;
      throw new Error(
        `Unsupported gateway provider: ${String(exhaustiveProvider)}`,
      );
    }
  }
}
