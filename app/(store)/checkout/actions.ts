"use server";

import { prisma } from "@/infrastructure/db/prismaClient";
import { PrismaCartRepository } from "@/infrastructure/repositories/PrismaCartRepository";
import { calculateShippingCost } from "@/lib/shipping-zones";

export interface OrderSummary {
  subtotal: number;
  shippingCost: number;
  total: number;
  itemCount: number;
}

export interface SavedAddress {
  id: number;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  province: string;
  postalCode: string;
  isDefault: boolean;
}

export async function getUserAddresses(): Promise<SavedAddress[]> {
  try {
    const { auth } = await import("@/lib/auth");
    const session = await auth();

    if (!session?.user?.id) {
      return [];
    }

    const userId = Number(session.user.id);
    const addresses = await prisma.address.findMany({
      where: { userId, isDeleted: false },
      orderBy: [
        { isDefault: "desc" },
        { createdAt: "desc" },
      ],
    });

    return addresses.map((addr) => ({
      id: addr.id,
      fullName: addr.fullName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2,
      city: addr.city,
      province: addr.province,
      postalCode: addr.postalCode,
      isDefault: addr.isDefault,
    }));
  } catch (error) {
    console.error("getUserAddresses error:", error);
    return [];
  }
}

export async function getOrderSummary(
  province?: string,
  items?: Array<{ productId: number; variantId: number | null; quantity: number }>
): Promise<OrderSummary> {
  try {
    // Si se proporcionan items (guest checkout), usar esos
    if (items && items.length > 0) {
      const productIds = items.map(i => i.productId);
      const products = await prisma.product.findMany({
        where: { id: { in: productIds } },
        include: { variants: true },
      });

      let subtotal = 0;
      for (const item of items) {
        const product = products.find(p => p.id === item.productId);
        if (!product) continue;

        const price = item.variantId
          ? product.variants.find(v => v.id === item.variantId)?.price ?? product.price
          : product.price;
        subtotal += Number(price) * item.quantity;
      }

      const shippingCost = province ? calculateShippingCost(province, subtotal) : 0;
      const total = subtotal + shippingCost;
      const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

      return { subtotal, shippingCost, total, itemCount };
    }

    // Si no se proporcionan items, usar el carrito de DB (usuarios autenticados)
    const { auth } = await import("@/lib/auth");
    const session = await auth();

    if (!session?.user?.id) {
      return { subtotal: 0, shippingCost: 0, total: 0, itemCount: 0 };
    }

    const userId = Number(session.user.id);
    const cartRepository = new PrismaCartRepository();
    const cart = await cartRepository.findByUserId(userId);

    if (!cart || cart.items.length === 0) {
      return { subtotal: 0, shippingCost: 0, total: 0, itemCount: 0 };
    }

    const productIds = cart.items.map(i => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: { variants: true },
    });

    let subtotal = 0;
    for (const item of cart.items) {
      const product = products.find(p => p.id === item.productId);
      if (!product) continue;

      const price = item.variantId
        ? product.variants.find(v => v.id === item.variantId)?.price ?? product.price
        : product.price;
      subtotal += Number(price) * item.quantity;
    }

    const shippingCost = province ? calculateShippingCost(province, subtotal) : 0;
    const total = subtotal + shippingCost;
    const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);

    return { subtotal, shippingCost, total, itemCount };
  } catch (error) {
    console.error("getOrderSummary error:", error);
    return { subtotal: 0, shippingCost: 0, total: 0, itemCount: 0 };
  }
}


