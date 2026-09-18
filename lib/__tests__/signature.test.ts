import { describe, expect, it } from "vitest";

import {
  canSatisfy,
  describeSignature,
  identityMapping,
  nodeInterfaceOf,
  signatureKey,
} from "../signature";
import { node, resource } from "./fixtures";

const signature = (inputs: string[], outputs: string[]) => ({
  inputs: inputs.map((name, index) => resource(`in-${index}`, name)),
  outputs: outputs.map((name, index) => resource(`out-${index}`, name)),
});

describe("signatureKey", () => {
  it("ignores port order", () => {
    expect(signatureKey(signature(["Order", "Coupon"], []))).toBe(
      signatureKey(signature(["Coupon", "Order"], []))
    );
  });

  it("ignores casing and padding", () => {
    expect(signatureKey(signature(["  Purchase   Order "], []))).toBe(
      signatureKey(signature(["purchase order"], []))
    );
  });

  it("distinguishes inputs from outputs", () => {
    expect(signatureKey(signature(["Order"], []))).not.toBe(
      signatureKey(signature([], ["Order"]))
    );
  });

  it("keeps a repeated port distinct from a single one", () => {
    expect(signatureKey(signature(["Order", "Order"], []))).not.toBe(
      signatureKey(signature(["Order"], []))
    );
  });

  it("differs as soon as one port differs", () => {
    expect(signatureKey(signature(["Order"], ["Invoice"]))).not.toBe(
      signatureKey(signature(["Order"], ["Receipt"]))
    );
  });
});

describe("canSatisfy", () => {
  it("accepts an exact match and maps the ports", () => {
    const required = signature(["Order"], ["Invoice"]);
    const offered = {
      inputs: [resource("m-in", "Order")],
      outputs: [resource("m-out", "Invoice")],
    };

    const result = canSatisfy(required, offered);

    expect(result).toEqual({
      ok: true,
      mapping: { inputs: { "in-0": "m-in" }, outputs: { "out-0": "m-out" } },
    });
  });

  it("accepts reordered ports", () => {
    const result = canSatisfy(signature(["Order", "Coupon"], []), {
      inputs: [resource("m-2", "Coupon"), resource("m-1", "Order")],
      outputs: [],
    });

    expect(result).toEqual({
      ok: true,
      mapping: { inputs: { "in-0": "m-1", "in-1": "m-2" }, outputs: {} },
    });
  });

  it("accepts a module that produces more than the usage consumes", () => {
    const result = canSatisfy(signature([], ["Invoice"]), {
      inputs: [],
      outputs: [resource("m-1", "Invoice"), resource("m-2", "Audit trail")],
    });

    expect(result.ok).toBe(true);
  });

  it("accepts a usage handed an input the module ignores", () => {
    const result = canSatisfy(signature(["Order", "Coupon"], []), {
      inputs: [resource("m-1", "Order")],
      outputs: [],
    });

    expect(result.ok).toBe(true);
  });

  it("refuses a module that needs an input the usage has no source for", () => {
    const result = canSatisfy(signature(["Order"], []), {
      inputs: [resource("m-1", "Order"), resource("m-2", "Credit check")],
      outputs: [],
    });

    expect(result).toEqual({
      ok: false,
      unmatched: [{ direction: "inputs", name: "Credit check" }],
    });
  });

  it("refuses a module that cannot produce an output the usage promises", () => {
    const result = canSatisfy(signature([], ["Invoice"]), { inputs: [], outputs: [] });

    expect(result).toEqual({
      ok: false,
      unmatched: [{ direction: "outputs", name: "Invoice" }],
    });
  });

  it("pairs duplicate names one for one", () => {
    const result = canSatisfy(signature([], ["Invoice", "Invoice"]), {
      inputs: [],
      outputs: [resource("m-1", "Invoice"), resource("m-2", "Invoice")],
    });

    expect(result).toEqual({
      ok: true,
      mapping: { inputs: {}, outputs: { "out-0": "m-1", "out-1": "m-2" } },
    });
  });
});

describe("identityMapping", () => {
  it("maps a node's ports onto themselves, for a module made from that node", () => {
    const usage = node("a", {
      inputs: [resource("i1", "Order")],
      outputs: [resource("o1", "Invoice")],
    });

    expect(identityMapping(usage)).toEqual({
      inputs: { i1: "i1" },
      outputs: { o1: "o1" },
    });
    expect(canSatisfy(nodeInterfaceOf(usage), nodeInterfaceOf(usage)).ok).toBe(true);
  });
});

describe("describeSignature", () => {
  it("reads as a interface summary", () => {
    expect(describeSignature(signature(["Order"], ["Invoice"]))).toBe("Order → Invoice");
    expect(describeSignature(signature([], []))).toBe("nothing → nothing");
  });
});
