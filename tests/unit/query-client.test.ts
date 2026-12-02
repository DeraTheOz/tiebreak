import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query/create-query-client";

describe("query client isolation", () => {
  it("keeps concurrent reads with the same key isolated between callers", async () => {
    const first = createQueryClient();
    const second = createQueryClient();
    const key = ["private-fixture"];

    try {
      const results = await Promise.all([
        first.fetchQuery({ queryKey: key, queryFn: async () => "first caller" }),
        second.fetchQuery({ queryKey: key, queryFn: async () => "second caller" }),
      ]);

      expect(results).toEqual(["first caller", "second caller"]);
      expect(first.getQueryData(key)).toBe("first caller");
      expect(second.getQueryData(key)).toBe("second caller");
      first.clear();
      expect(second.getQueryData(key)).toBe("second caller");
    } finally {
      first.clear();
      second.clear();
    }
  });

  it("surfaces read errors without retrying or substituting empty data", async () => {
    const client = createQueryClient();
    const queryFn = vi.fn().mockRejectedValue(new Error("Fixture unavailable"));

    try {
      await expect(client.fetchQuery({ queryKey: ["failure"], queryFn }))
        .rejects.toThrow("Fixture unavailable");
      expect(queryFn).toHaveBeenCalledTimes(1);
      expect(client.getQueryData(["failure"])).toBeUndefined();
      expect(client.getQueryState(["failure"])?.status).toBe("error");
    } finally {
      client.clear();
    }
  });

  it("does not automatically replay a failed mutation", async () => {
    const client = createQueryClient();
    const mutationFn = vi.fn().mockRejectedValue(new Error("Fixture conflict"));

    try {
      const mutation = client.getMutationCache().build(client, { mutationFn });
      await expect(mutation.execute(undefined)).rejects.toThrow("Fixture conflict");
      expect(mutationFn).toHaveBeenCalledTimes(1);
    } finally {
      client.clear();
    }
  });
});
