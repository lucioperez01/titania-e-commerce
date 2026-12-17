export interface OrderShippedData {
  orderNumber: number;
  customerName: string;
  trackingNumber: string;
  whatsappLink?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderOrderShippedEmail(data: OrderShippedData): string {
  const { orderNumber, customerName, trackingNumber, whatsappLink } = data;
  const whatsappButton = whatsappLink
    ? `
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin: 28px auto 0 auto;">
                <tr>
                  <td align="center" bgcolor="#25D366" style="border-radius: 8px;">
                    <a href="${escapeHtml(whatsappLink)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 14px 24px; color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; border-radius: 8px;">
                      💬 Consultar por WhatsApp
                    </a>
                  </td>
                </tr>
              </table>`
    : "";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tu pedido está en camino</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #f4f4f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f4f7; padding: 32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width: 100%; max-width: 600px; background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 18px rgba(30, 20, 50, 0.08);">
          <tr>
            <td style="background-color: #7c3aed; padding: 36px 24px; text-align: center;">
              <p style="margin: 0 0 12px 0; font-size: 32px; line-height: 1;">📦</p>
              <h1 style="margin: 0; color: #ffffff; font-size: 25px; line-height: 1.3; font-weight: 700;">¡Tu pedido está en camino!</h1>
              <p style="margin: 10px 0 0 0; color: #ede9fe; font-size: 14px;">Pedido #${orderNumber}</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 28px;">
              <h2 style="margin: 0 0 12px 0; color: #1f1b2d; font-size: 20px; line-height: 1.4; font-weight: 600;">¡Hola, ${escapeHtml(customerName)}!</h2>
              <p style="margin: 0; color: #5f5b69; font-size: 15px; line-height: 1.7;">
                Te contamos que despachamos tu pedido y ya está en camino. ¡Esperamos que lo recibas muy pronto!
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin: 24px 0 0 0; background-color: #f7f5fb; border: 1px solid #eee9f7; border-radius: 8px;">
                <tr>
                  <td style="padding: 18px 20px;">
                    <p style="margin: 0 0 8px 0; color: #6b6675; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.7px;">Tu número de seguimiento</p>
                    <p style="margin: 0; color: #6d28d9; font-size: 20px; line-height: 1.4; font-weight: 700; font-family: monospace; letter-spacing: 1px;">
                      ${escapeHtml(trackingNumber)}
                    </p>
                  </td>
                </tr>
              </table>
              <p style="margin: 20px 0 0 0; color: #5f5b69; font-size: 14px; line-height: 1.7;">
                Usá este número para consultar el estado de tu envío. Si necesitás ayuda, escribinos y te damos una mano.
              </p>
              ${whatsappButton}
              <p style="margin: 24px 0 0 0; color: #85818d; font-size: 12px; line-height: 1.6; text-align: center;">
                También podés responder directamente a este email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #faf9fc; padding: 20px 24px; text-align: center; border-top: 1px solid #f0edf4;">
              <p style="margin: 0; color: #9995a1; font-size: 11px;">
                © ${new Date().getFullYear()} Titania. Todos los derechos reservados.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
