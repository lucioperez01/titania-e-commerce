import { prisma } from "@/infrastructure/db/prismaClient";
import { calculateShippingCost } from "@/lib/shipping-zones";
import type { OrderStatus } from "@prisma/client";

export interface CreateWhatsAppOrderInput {
  userId: number | null;
  email: string;
  fullName: string;
  phone: string;
  address: {
    line1: string;
    city: string;
    province: string;
    postalCode: string;
  };
  items: Array<{
    productId: number;
    variantId: number | null;
    quantity: number;
  }>;
  couponCode?: string | null;
  promotionId?: number | null;
  discountAmount?: number;
  mailing?: boolean;
}

export interface CreateWhatsAppOrderOutput {
  orderId: number;
  orderNumber: string;
  status: OrderStatus;
  subtotal: number;
  shippingCost: number;
  discountAmount: number;
  total: number;
  items: Array<{
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  shippingAddress: {
    line1: string;
    city: string;
    province: string;
    postalCode: string;
  };
  customerEmail: string;
  customerName: string;
}

export class OrderCreationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderCreationError";
  }
}

export async function createWhatsAppOrder(
  input: CreateWhatsAppOrderInput
): Promise<CreateWhatsAppOrderOutput> {
  // Validate items not empty
  if (input.items.length === 0) {
    throw new OrderCreationError("El carrito está vacío");
  }

  // Validate quantities
  for (const item of input.items) {
    if (item.quantity <= 0) {
      throw new OrderCreationError("Las cantidades deben ser mayores a cero");
    }
  }

  const productIds = input.items.map((i) => i.productId);

  const result = await prisma.$transaction(async (tx) => {
    // ── 1. Fetch all products with variants ──────────────────────────────────
    const products = await tx.product.findMany({
      where: {
        id: { in: productIds },
        isDeleted: false,
        isOnline: true,
      },
      include: { variants: true },
    });

    // Validate all products exist
    const productMap = new Map(products.map((p) => [p.id, p]));
    for (const item of input.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new OrderCreationError(
          `Producto #${item.productId} no encontrado`
        );
      }
    }

    // ── 2. Validate stock & calculate subtotal using DB prices ───────────────
    let subtotal = 0;
    const resolvedItems: Array<{
      productId: number;
      variantId: number | null;
      quantity: number;
      unitPrice: number;
      productName: string;
    }> = [];

    for (const item of input.items) {
      const product = productMap.get(item.productId)!;
      let unitPrice: number;
      let availableStock: number;

      if (item.variantId !== null) {
        const variant = product.variants.find(
          (v) => v.id === item.variantId && !v.isDeleted
        );
        if (!variant) {
          throw new OrderCreationError(
            `Variante #${item.variantId} no encontrada para producto #${item.productId}`
          );
        }
        unitPrice = Number(variant.price);
        availableStock = variant.stock - variant.reservedStock;
      } else {
        unitPrice = Number(product.price);
        availableStock = product.stock - product.reservedStock;
      }

      if (item.quantity > availableStock) {
        throw new OrderCreationError(
          `Stock insuficiente para "${product.name}". Disponible: ${availableStock}, solicitado: ${item.quantity}`
        );
      }

      subtotal += unitPrice * item.quantity;
      resolvedItems.push({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice,
        productName: product.name,
      });
    }

    // ── 3. Calculate shipping ────────────────────────────────────────────────
    const shippingCost = calculateShippingCost(
      input.address.province,
      subtotal
    );

    // ── 4. Calculate discount ────────────────────────────────────────────────
    const discountAmount = input.discountAmount ?? 0;

    if (
      input.promotionId &&
      input.couponCode
    ) {
      const promotion = await tx.promotion.findFirst({
        where: {
          id: input.promotionId,
          active: true,
          isDeleted: false,
          couponCode: input.couponCode,
          OR: [
            { endsAt: { gte: new Date() } },
            { endsAt: null },
          ],
        },
      });
      if (!promotion) {
        throw new OrderCreationError("Cupón inválido o expirado");
      }
    }

    const total = subtotal + shippingCost - discountAmount;

    // ── 5. Create Address ────────────────────────────────────────────────────
    const address = await tx.address.create({
      data: {
        userId: input.userId,
        fullName: input.fullName,
        phone: input.phone,
        line1: input.address.line1,
        city: input.address.city,
        province: input.address.province,
        postalCode: input.address.postalCode,
        country: "AR",
      },
    });

    // ── 6. Create Order ─────────────────────────────────────────────────────
    const order = await tx.order.create({
      data: {
        userId: input.userId,
        email: input.email,
        fullName: input.fullName,
        phone: input.phone,
        subtotal,
        total,
        shippingCost,
        shippingAddressId: address.id,
        couponCode: input.couponCode ?? null,
        promotionId: input.promotionId ?? null,
        discountAmount: discountAmount > 0 ? discountAmount : null,
        status: "PENDING",
        items: {
          create: resolvedItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
            price: item.unitPrice,
          })),
        },
      },
      include: { items: true },
    });

    // ── 7. Decrement stock ──────────────────────────────────────────────────
    for (const item of input.items) {
      if (item.variantId !== null) {
        await tx.productVariant.update({
          where: { id: item.variantId },
          data: { stock: { decrement: item.quantity } },
        });
      } else {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }
    }

    // ── 8. Update user mailing if authenticated ─────────────────────────────
    if (input.userId !== null && input.mailing !== undefined) {
      await tx.user.update({
        where: { id: input.userId },
        data: { mailing: input.mailing },
      });

      // Also save to MailingConsent for remarketing
      await tx.mailingConsent.create({
        data: {
          email: input.email,
          consent: input.mailing,
          source: "checkout_user",
          orderId: order.id,
        },
      });
    }

    // ── 9. Save guest mailing consent to MailingConsent table ───────────────
    if (input.userId === null && input.mailing) {
      await tx.mailingConsent.create({
        data: {
          email: input.email,
          consent: true,
          source: "checkout_guest",
          orderId: order.id,
        },
      });
    }

    return { order, resolvedItems, subtotal, shippingCost, discountAmount, total, address };
  });

  return {
    orderId: result.order.id,
    orderNumber: `ORD-${String(result.order.id).padStart(6, "0")}`,
    status: result.order.status as OrderStatus,
    subtotal: result.subtotal,
    shippingCost: result.shippingCost,
    discountAmount: result.discountAmount,
    total: result.total,
    items: result.resolvedItems.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.unitPrice * item.quantity,
    })),
    shippingAddress: {
      line1: result.address.line1,
      city: result.address.city,
      province: result.address.province,
      postalCode: result.address.postalCode,
    },
    customerEmail: input.email,
    customerName: input.fullName,
  };
}
