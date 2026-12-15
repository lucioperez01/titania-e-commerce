import {
  createWhatsAppOrder,
  OrderCreationError,
  type CreateWhatsAppOrderInput,
} from "@/application/use-cases/create-whatsapp-order";

// ── Mock Prisma ──────────────────────────────────────────────────────────────

const mockProductFindMany = jest.fn();
const mockPromotionFindFirst = jest.fn();
const mockAddressCreate = jest.fn();
const mockOrderCreate = jest.fn();
const mockProductUpdate = jest.fn();
const mockProductVariantUpdate = jest.fn();
const mockUserUpdate = jest.fn();
const mockMailingConsentCreate = jest.fn();

jest.mock("@/infrastructure/db/prismaClient", () => ({
  prisma: {
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        product: {
          findMany: mockProductFindMany,
          update: mockProductUpdate,
        },
        productVariant: {
          update: mockProductVariantUpdate,
        },
        promotion: {
          findFirst: mockPromotionFindFirst,
        },
        address: {
          create: mockAddressCreate,
        },
        order: {
          create: mockOrderCreate,
        },
        user: {
          update: mockUserUpdate,
        },
        mailingConsent: {
          create: mockMailingConsentCreate,
        },
      })
    ),
  },
}));

jest.mock("@/lib/shipping-zones", () => ({
  calculateShippingCost: jest.fn().mockReturnValue(17000),
}));

// ── Test data ────────────────────────────────────────────────────────────────

const mockProducts = [
  {
    id: 1,
    name: "Remera Básica",
    price: 10000,
    stock: 50,
    reservedStock: 0,
    isDeleted: false,
    isOnline: true,
    variants: [],
  },
  {
    id: 2,
    name: "Pantalón Cargo",
    price: 25000,
    stock: 10,
    reservedStock: 0,
    isDeleted: false,
    isOnline: true,
    variants: [
      {
        id: 101,
        price: 27000,
        stock: 5,
        reservedStock: 0,
        isDeleted: false,
      },
    ],
  },
];

const baseInput: CreateWhatsAppOrderInput = {
  userId: null,
  email: "cliente@email.com",
  fullName: "Juan Pérez",
  phone: "+54 9 11 1234-5678",
  address: {
    line1: "Av. Corrientes 1234",
    city: "CABA",
    province: "CABA",
    postalCode: "1043",
  },
  items: [
    { productId: 1, variantId: null, quantity: 2 },
    { productId: 2, variantId: null, quantity: 1 },
  ],
};

describe("createWhatsAppOrder", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProductFindMany.mockResolvedValue(mockProducts);
    mockAddressCreate.mockResolvedValue({
      id: 1,
      line1: "Av. Corrientes 1234",
      city: "CABA",
      province: "CABA",
      postalCode: "1043",
    });
    mockOrderCreate.mockResolvedValue({
      id: 42,
      status: "PENDING",
      items: [],
    });
    mockPromotionFindFirst.mockResolvedValue(null);
  });

  it("creates order for guest (userId: null)", async () => {
    const result = await createWhatsAppOrder(baseInput);

    expect(result.orderId).toBe(42);
    expect(result.customerEmail).toBe("cliente@email.com");
    expect(result.customerName).toBe("Juan Pérez");
    expect(mockAddressCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: null }),
      })
    );
    expect(mockOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: null }),
      })
    );
  });

  it("creates order for authenticated user (userId: 5)", async () => {
    const input = { ...baseInput, userId: 5 };
    const result = await createWhatsAppOrder(input);

    expect(result.orderId).toBe(42);
    expect(mockAddressCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 5 }),
      })
    );
  });

  it("calculates subtotal correctly (sum of quantity * DB price)", async () => {
    const result = await createWhatsAppOrder(baseInput);

    // 2 * 10000 + 1 * 25000 = 45000
    expect(result.subtotal).toBe(45000);
  });

  it("calculates shipping cost using shipping-zones logic", async () => {
    const { calculateShippingCost } = await import("@/lib/shipping-zones");
    const result = await createWhatsAppOrder(baseInput);

    expect(calculateShippingCost).toHaveBeenCalledWith("CABA", 45000);
    expect(result.shippingCost).toBe(17000);
  });

  it("applies discount correctly", async () => {
    const input = { ...baseInput, discountAmount: 5000 };
    const result = await createWhatsAppOrder(input);

    // subtotal: 45000, shipping: 17000, discount: 5000
    // total: 45000 + 17000 - 5000 = 57000
    expect(result.discountAmount).toBe(5000);
    expect(result.total).toBe(57000);
  });

  it("creates Address record with correct data", async () => {
    await createWhatsAppOrder(baseInput);

    expect(mockAddressCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        fullName: "Juan Pérez",
        phone: "+54 9 11 1234-5678",
        line1: "Av. Corrientes 1234",
        city: "CABA",
        province: "CABA",
        postalCode: "1043",
        country: "AR",
      }),
    });
  });

  it("creates Order record with status PENDING", async () => {
    await createWhatsAppOrder(baseInput);

    expect(mockOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "PENDING",
        }),
      })
    );
  });

  it("creates OrderItem records with DB prices", async () => {
    await createWhatsAppOrder(baseInput);

    expect(mockOrderCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          items: expect.objectContaining({
            create: expect.arrayContaining([
              expect.objectContaining({
                productId: 1,
                quantity: 2,
                price: 10000,
              }),
              expect.objectContaining({
                productId: 2,
                quantity: 1,
                price: 25000,
              }),
            ]),
          }),
        }),
      })
    );
  });

  it("decrements stock for all items", async () => {
    await createWhatsAppOrder(baseInput);

    expect(mockProductUpdate).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { stock: { decrement: 2 } },
    });
    expect(mockProductUpdate).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { stock: { decrement: 1 } },
    });
  });

  it("uses DB prices, NOT client prices (security test)", async () => {
    // Client could try to send a different price, but use case ignores it
    const input = { ...baseInput };
    // There's no "clientPrice" field - prices come from DB only
    const result = await createWhatsAppOrder(input);

    // 2 * 10000 (DB price) + 1 * 25000 (DB price) = 45000
    expect(result.subtotal).toBe(45000);
    expect(result.items[0].unitPrice).toBe(10000);
    expect(result.items[1].unitPrice).toBe(25000);
  });

  it("validates product existence (throws if product not found)", async () => {
    mockProductFindMany.mockResolvedValue([mockProducts[0]]); // Missing product 2

    await expect(
      createWhatsAppOrder(baseInput)
    ).rejects.toThrow(OrderCreationError);

    await expect(
      createWhatsAppOrder(baseInput)
    ).rejects.toThrow("no encontrado");
  });

  it("validates stock availability (throws if insufficient stock)", async () => {
    const lowStockProducts = [
      { ...mockProducts[0], stock: 1 }, // Only 1 in stock
      mockProducts[1],
    ];
    mockProductFindMany.mockResolvedValue(lowStockProducts);

    await expect(
      createWhatsAppOrder(baseInput)
    ).rejects.toThrow(OrderCreationError);

    await expect(
      createWhatsAppOrder(baseInput)
    ).rejects.toThrow("Stock insuficiente");
  });

  it("updates User.mailing for authenticated users", async () => {
    const input = { ...baseInput, userId: 5, mailing: true };
    await createWhatsAppOrder(input);

    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { mailing: true },
    });
  });

  it("returns complete order summary", async () => {
    const result = await createWhatsAppOrder(baseInput);

    expect(result).toMatchObject({
      orderId: 42,
      orderNumber: "ORD-000042",
      status: "PENDING",
      subtotal: 45000,
      shippingCost: 17000,
      discountAmount: 0,
      total: 62000,
      customerEmail: "cliente@email.com",
      customerName: "Juan Pérez",
      shippingAddress: {
        line1: "Av. Corrientes 1234",
        city: "CABA",
        province: "CABA",
        postalCode: "1043",
      },
    });

    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      productId: 1,
      productName: "Remera Básica",
      quantity: 2,
      unitPrice: 10000,
      subtotal: 20000,
    });
    expect(result.items[1]).toMatchObject({
      productId: 2,
      productName: "Pantalón Cargo",
      quantity: 1,
      unitPrice: 25000,
      subtotal: 25000,
    });
  });

  it("throws for empty items array", async () => {
    const input = { ...baseInput, items: [] };
    await expect(createWhatsAppOrder(input)).rejects.toThrow(
      "carrito está vacío"
    );
  });

  it("uses variant price when variantId is provided", async () => {
    const input = {
      ...baseInput,
      items: [{ productId: 2, variantId: 101, quantity: 1 }],
    };
    const result = await createWhatsAppOrder(input);

    expect(result.items[0].unitPrice).toBe(27000); // Variant price, not product price
    expect(result.subtotal).toBe(27000);
  });
});
