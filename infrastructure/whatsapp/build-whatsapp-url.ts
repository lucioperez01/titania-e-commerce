import type { CreateWhatsAppOrderOutput } from "@/application/use-cases/create-whatsapp-order";

export interface BuildWhatsAppUrlInput {
  orderSummary: CreateWhatsAppOrderOutput;
  whatsappNumber: string;
}

export interface BuildWhatsAppUrlOutput {
  url: string;
  message: string;
}

const MAX_MESSAGE_LENGTH = 5000;

function formatCurrency(amount: number): string {
  return amount.toLocaleString("es-AR");
}

function sanitizePhoneNumber(number: string): string {
  // Keep leading + if present, strip everything else that's not a digit
  const hasPlus = number.startsWith("+");
  const digits = number.replace(/\D/g, "");
  return hasPlus ? `+${digits}` : digits;
}

function buildMessage(order: CreateWhatsAppOrderOutput): string {
  const lines: string[] = [];

  lines.push("🛒 *Nuevo Pedido Titania*");
  lines.push("");
  lines.push("*Productos:*");

  for (const item of order.items) {
    const unitPriceStr = formatCurrency(item.unitPrice);
    if (item.quantity === 1) {
      lines.push(`• 1x ${item.productName} — $${unitPriceStr}`);
    } else {
      const itemSubtotal = formatCurrency(item.subtotal);
      lines.push(
        `• ${item.quantity}x ${item.productName} — $${unitPriceStr} c/u = $${itemSubtotal}`
      );
    }
  }

  lines.push("");
  lines.push(`*Subtotal:* $${formatCurrency(order.subtotal)}`);
  lines.push(`*Envío:* $${formatCurrency(order.shippingCost)}`);

  if (order.discountAmount > 0) {
    lines.push(`*Descuento:* -$${formatCurrency(order.discountAmount)}`);
  }

  lines.push(`*Total:* $${formatCurrency(order.total)}`);
  lines.push("");
  lines.push("*Datos del cliente:*");
  lines.push(`📧 Email: ${order.customerEmail}`);
  lines.push(`👤 Nombre: ${order.customerName}`);

  lines.push("");
  lines.push("*Dirección de envío:*");
  const addr = order.shippingAddress;
  lines.push(
    `📍 ${addr.line1}, ${addr.city}, ${addr.province}, CP ${addr.postalCode}`
  );

  return lines.join("\n");
}

function truncateMessage(message: string, maxLen: number): string {
  if (message.length <= maxLen) return message;

  const lines = message.split("\n");

  // Find where the product list ends (before totals)
  const totalsStartIdx = lines.findIndex((l) => l.startsWith("*Subtotal:*"));
  if (totalsStartIdx === -1) {
    return message.slice(0, maxLen);
  }

  // Keep header + truncated product list + totals
  const header = lines.slice(0, 2).join("\n"); // "🛒 *Nuevo Pedido Titania*" + ""
  const productLines = lines.slice(2, totalsStartIdx);
  const totalsAndRest = lines.slice(totalsStartIdx);

  // Build truncated product list
  let truncatedProducts = "";
  const overhead =
    header.length +
    2 + // newlines
    totalsAndRest.join("\n").length +
    50; // buffer for truncation notice

  for (const line of productLines) {
    if (truncatedProducts.length + line.length + 1 > maxLen - overhead) {
      truncatedProducts += "• ...y más productos\n";
      break;
    }
    truncatedProducts += line + "\n";
  }

  const result = header + "\n" + truncatedProducts + totalsAndRest.join("\n");
  return result.length > maxLen ? result.slice(0, maxLen) : result;
}

export function buildWhatsAppUrl(
  input: BuildWhatsAppUrlInput
): BuildWhatsAppUrlOutput {
  const { orderSummary, whatsappNumber } = input;

  if (orderSummary.items.length === 0) {
    throw new Error("No se puede generar un pedido sin productos");
  }

  let message = buildMessage(orderSummary);

  if (message.length > MAX_MESSAGE_LENGTH) {
    message = truncateMessage(message, MAX_MESSAGE_LENGTH);
  }

  const sanitizedNumber = sanitizePhoneNumber(whatsappNumber);
  const encoded = encodeURIComponent(message);
  const url = `https://wa.me/${sanitizedNumber}?text=${encoded}`;

  return { url, message };
}
