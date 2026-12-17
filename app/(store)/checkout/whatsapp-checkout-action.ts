"use server";

import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/infrastructure/db/prismaClient";
import { PrismaCartRepository } from "@/infrastructure/repositories/PrismaCartRepository";
import {
  createWhatsAppOrder,
  OrderCreationError,
} from "@/application/use-cases/create-whatsapp-order";
import { buildWhatsAppUrl } from "@/infrastructure/whatsapp/build-whatsapp-url";
import { sendOrderEmailAsync } from "@/lib/email/send-order-emails";

const whatsappCheckoutSchema = z.object({
  email: z.string().email("Email inválido"),
  fullName: z.string().min(2, "Nombre muy corto"),
  phone: z.string().min(8, "Teléfono inválido"),
  addressLine1: z.string().min(5, "Dirección muy corta"),
  addressCity: z.string().min(2, "Ciudad inválida"),
  addressProvince: z.string().min(2, "Provincia inválida"),
  addressPostalCode: z
    .string()
    .regex(/^\d{4}$/, "Código postal inválido"),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().nullable(),
        quantity: z.number().int().positive().max(100),
      })
    )
    .min(1, "Carrito vacío"),
  couponCode: z.string().nullable().optional(),
  promotionId: z.number().int().nullable().optional(),
  discountAmount: z.number().min(0).optional(),
  mailing: z.boolean().optional(),
});

export type WhatsAppCheckoutResult = {
  success: boolean;
  whatsappUrl?: string;
  error?: string;
};

export async function whatsappCheckoutAction(
  formData: FormData
): Promise<WhatsAppCheckoutResult> {
  try {
    // ── 1. Parse form data ───────────────────────────────────────────────────
    const rawItems = formData.get("items");
    let parsedItems: unknown[] = [];

    if (typeof rawItems === "string") {
      try {
        parsedItems = JSON.parse(rawItems);
      } catch {
        return { success: false, error: "Formato de productos inválido" };
      }
    }

    const raw = {
      email: formData.get("email"),
      fullName: formData.get("fullName"),
      phone: formData.get("phone"),
      addressLine1: formData.get("addressLine1"),
      addressCity: formData.get("addressCity"),
      addressProvince: formData.get("addressProvince"),
      addressPostalCode: formData.get("addressPostalCode"),
      items: parsedItems,
      couponCode: formData.get("couponCode") ?? undefined,
      promotionId: formData.get("promotionId")
        ? Number(formData.get("promotionId"))
        : undefined,
      discountAmount: formData.get("discountAmount")
        ? Number(formData.get("discountAmount"))
        : undefined,
      mailing: formData.get("mailing") === "true",
    };

    // ── 2. Validate with Zod ─────────────────────────────────────────────────
    const parsed = whatsappCheckoutSchema.safeParse(raw);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? "Datos inválidos";
      return { success: false, error: firstError };
    }

    const data = parsed.data;

    // ── 3. Check authentication ──────────────────────────────────────────────
    const session = await auth();
    let userId: number | null = null;
    let items = data.items;

    if (session?.user?.id) {
      userId = Number(session.user.id);

      // For authenticated users, get items from DB cart
      const cartRepository = new PrismaCartRepository();
      const cart = await cartRepository.findByUserId(userId);

      if (cart && cart.items.length > 0) {
        items = cart.items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId ?? null,
          quantity: item.quantity,
        }));
      }
    }

    // ── 4. Create order via use case ─────────────────────────────────────────
    const orderSummary = await createWhatsAppOrder({
      userId,
      email: data.email,
      fullName: data.fullName,
      phone: data.phone,
      address: {
        line1: data.addressLine1,
        city: data.addressCity,
        province: data.addressProvince,
        postalCode: data.addressPostalCode,
      },
      items,
      couponCode: data.couponCode ?? null,
      promotionId: data.promotionId ?? null,
      discountAmount: data.discountAmount ?? 0,
      mailing: data.mailing,
    });

    // ── 5. Build WhatsApp URL ────────────────────────────────────────────────
    const whatsappNumber = process.env.WHATSAPP_NUMBER ?? "";
    if (!whatsappNumber) {
      return {
        success: false,
        error: "Número de WhatsApp no configurado",
      };
    }

    const { url } = buildWhatsAppUrl({
      orderSummary,
      whatsappNumber,
    });

    // ── 6. Mark cart as converted for authenticated users ────────────────────
    if (userId !== null) {
      const cart = await prisma.cart.findFirst({
        where: { userId, status: "ACTIVE" },
      });
      if (cart) {
        await prisma.cart.update({
          where: { id: cart.id },
          data: { status: "CONVERTED" },
        });
      }
    }

    // ── 7. Send confirmation emails ─────────────────────────────────────────
    // Send confirmation email to customer
    sendOrderEmailAsync("order.created", {
      orderNumber: orderSummary.orderId,
      customerName: data.fullName,
      customerEmail: data.email,
      items: orderSummary.items.map(item => ({
        name: item.productName,
        quantity: item.quantity,
        price: item.unitPrice,
      })),
      total: orderSummary.total,
      paymentLink: url,
    });

    // Notify admin of new sale (without sending to customer)
    sendOrderEmailAsync("order.paid", {
      orderNumber: orderSummary.orderId,
      customerName: data.fullName,
      customerEmail: data.email,
      items: orderSummary.items.map(item => ({
        name: item.productName,
        quantity: item.quantity,
        price: item.unitPrice,
      })),
      total: orderSummary.total,
      paymentLink: url,
      shippingAddress: {
        line1: data.addressLine1,
        line2: undefined,
        city: data.addressCity,
        province: data.addressProvince,
        postalCode: data.addressPostalCode,
        country: "AR",
      },
      skipCustomerEmail: true,
    });

    return { success: true, whatsappUrl: url };
  } catch (error: unknown) {
    if (error instanceof OrderCreationError) {
      return { success: false, error: error.message };
    }
    return { success: false, error: "Error interno al procesar el pedido" };
  }
}
