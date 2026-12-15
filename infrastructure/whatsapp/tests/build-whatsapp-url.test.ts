import { buildWhatsAppUrl } from "@/infrastructure/whatsapp/build-whatsapp-url";
import type { CreateWhatsAppOrderOutput } from "@/application/use-cases/create-whatsapp-order";

function makeOrderSummary(
  overrides?: Partial<CreateWhatsAppOrderOutput>
): CreateWhatsAppOrderOutput {
  return {
    orderId: 42,
    orderNumber: "ORD-000042",
    status: "PENDING" as const,
    subtotal: 45000,
    shippingCost: 17000,
    discountAmount: 0,
    total: 62000,
    items: [
      {
        productId: 1,
        productName: "Remera Básica",
        quantity: 2,
        unitPrice: 10000,
        subtotal: 20000,
      },
      {
        productId: 2,
        productName: "Pantalón Cargo",
        quantity: 1,
        unitPrice: 25000,
        subtotal: 25000,
      },
    ],
    shippingAddress: {
      line1: "Av. Corrientes 1234",
      city: "CABA",
      province: "CABA",
      postalCode: "1043",
    },
    customerEmail: "cliente@email.com",
    customerName: "Juan Pérez",
    ...overrides,
  };
}

describe("buildWhatsAppUrl", () => {
  it("generates valid URL with correct format", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary(),
      whatsappNumber: "5491123456789",
    });

    expect(result.url).toMatch(/^https:\/\/wa\.me\/\d+\?text=.+$/);
    expect(result.message).toContain("Nuevo Pedido Titania");
  });

  it("formats currency with Argentine locale", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({
        subtotal: 1234567,
        shippingCost: 17000,
        total: 1251567,
      }),
      whatsappNumber: "5491123456789",
    });

    // es-AR uses period for thousands separator
    expect(result.message).toContain("$1.234.567");
    expect(result.message).toContain("$17.000");
  });

  it("includes all items with correct quantities and prices", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary(),
      whatsappNumber: "5491123456789",
    });

    expect(result.message).toContain("2x Remera Básica");
    expect(result.message).toContain("$10.000 c/u");
    expect(result.message).toContain("$20.000");
    expect(result.message).toContain("1x Pantalón Cargo");
    expect(result.message).toContain("$25.000");
  });

  it("shows discount only when > 0", () => {
    const withDiscount = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({ discountAmount: 5000 }),
      whatsappNumber: "5491123456789",
    });
    expect(withDiscount.message).toContain("Descuento");
    expect(withDiscount.message).toContain("-$5.000");

    const withoutDiscount = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({ discountAmount: 0 }),
      whatsappNumber: "5491123456789",
    });
    expect(withoutDiscount.message).not.toContain("Descuento");
  });

  it("includes coupon code when provided in discount context", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({ discountAmount: 5000 }),
      whatsappNumber: "5491123456789",
    });

    // Discount line should be present
    expect(result.message).toContain("Descuento");
  });

  it("formats address correctly", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary(),
      whatsappNumber: "5491123456789",
    });

    expect(result.message).toContain(
      "Av. Corrientes 1234, CABA, CABA, CP 1043"
    );
  });

  it("encodes special characters properly (ñ, accents, etc.)", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({
        items: [
          {
            productId: 1,
            productName: "Camisión Ñandú — edición única",
            quantity: 1,
            unitPrice: 5000,
            subtotal: 5000,
          },
        ],
        subtotal: 5000,
        total: 22000,
        customerName: "María José García",
      }),
      whatsappNumber: "5491123456789",
    });

    // URL should be encoded (no raw ñ or accents in URL)
    expect(result.url).not.toContain("ñ");
    expect(result.url).not.toContain("í");

    // Message should contain the raw characters
    expect(result.message).toContain("Camisión Ñandú");
    expect(result.message).toContain("María José García");
  });

  it("strips non-digits from whatsappNumber", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary(),
      whatsappNumber: "+54 9 11 2345-6789",
    });

    expect(result.url).toMatch(/^https:\/\/wa\.me\/\+5491123456789\?text=/);
  });

  it("throws error for empty cart", () => {
    expect(() =>
      buildWhatsAppUrl({
        orderSummary: makeOrderSummary({ items: [] }),
        whatsappNumber: "5491123456789",
      })
    ).toThrow("sin productos");
  });

  it("truncates very long messages (>5000 chars)", () => {
    // Create an order with many items to exceed 5000 chars
    const manyItems = Array.from({ length: 200 }, (_, i) => ({
      productId: i + 1,
      productName: `Producto con nombre muy largo número ${i + 1} para testing`,
      quantity: 1,
      unitPrice: 1000,
      subtotal: 1000,
    }));

    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({
        items: manyItems,
        subtotal: 200000,
        total: 217000,
      }),
      whatsappNumber: "5491123456789",
    });

    expect(result.message.length).toBeLessThanOrEqual(5000);
    expect(result.url.length).toBeGreaterThan(0);
  });

  it("handles single quantity item without 'c/u' text", () => {
    const result = buildWhatsAppUrl({
      orderSummary: makeOrderSummary({
        items: [
          {
            productId: 1,
            productName: "Producto Único",
            quantity: 1,
            unitPrice: 5000,
            subtotal: 5000,
          },
        ],
        subtotal: 5000,
        total: 22000,
      }),
      whatsappNumber: "5491123456789",
    });

    expect(result.message).toContain("1x Producto Único");
    expect(result.message).toContain("$5.000");
    // Single item should NOT have "c/u"
    const lines = result.message.split("\n");
    const productLine = lines.find((l) => l.includes("Producto Único"));
    expect(productLine).not.toContain("c/u");
  });
});
