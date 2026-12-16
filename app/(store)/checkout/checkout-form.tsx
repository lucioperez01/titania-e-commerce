"use client";

import { useState, useEffect, useTransition, useMemo, useCallback } from "react";
import { getOrderSummary, getUserAddresses, type SavedAddress } from "./actions";
import { whatsappCheckoutAction } from "./whatsapp-checkout-action";
import { useCart } from "@/components/cart/cart-provider";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { LogIn, MapPin, Plus } from "lucide-react";
import { ProvinceSelect } from "@/components/checkout/province-select";
import { calculateShippingCost, FREE_SHIPPING_THRESHOLD } from "@/lib/shipping-zones";
import { CouponInput } from "./coupon-input";

export default function CheckoutForm() {
  const { state: cartState, dispatch } = useCart();
  const { data: session } = useSession();
  const [isPending, startTransition] = useTransition();
  const [mailing, setMailing] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [useNewAddress, setUseNewAddress] = useState(false);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressCity, setAddressCity] = useState("");
  const [addressProvince, setAddressProvince] = useState("");
  const [addressPostalCode, setAddressPostalCode] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [orderSummary, setOrderSummary] = useState({ subtotal: 0, shippingCost: 0, total: 0, itemCount: 0 });
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [promotionId, setPromotionId] = useState<number | null>(null);

  const isAuthenticated = !!session?.user?.id;
  const sessionEmail = session?.user?.email ?? "";
  const totalItems = cartState.items.reduce((sum, item) => sum + item.quantity, 0);

  // Derive email: session email for authenticated users (until they edit), or user-edited email for guests
  const effectiveEmail = isAuthenticated && sessionEmail && !email ? sessionEmail : email;

  const handleSelectAddress = useCallback((address: SavedAddress) => {
    setSelectedAddressId(address.id);
    setUseNewAddress(false);
    setFullName(address.fullName);
    setPhone(address.phone);
    setAddressLine1(address.line1);
    setAddressCity(address.city);
    setAddressProvince(address.province);
    setAddressPostalCode(address.postalCode);
  }, []);

  // Cargar direcciones guardadas (solo para usuarios autenticados)
  useEffect(() => {
    if (isAuthenticated) {
      getUserAddresses().then((addresses) => {
        setSavedAddresses(addresses);
        if (addresses.length > 0 && !selectedAddressId && !useNewAddress) {
          const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
          handleSelectAddress(defaultAddr);
        }
      }, () => setMessage({ type: "error", text: "No se pudieron cargar las direcciones guardadas." }));
    }
  }, [isAuthenticated, selectedAddressId, useNewAddress, handleSelectAddress]);

  function handleUseNewAddress() {
    setUseNewAddress(true);
    setSelectedAddressId(null);
    setFullName("");
    setPhone("");
    setAddressLine1("");
    setAddressCity("");
    setAddressProvince("");
    setAddressPostalCode("");
  }

  const calculatedShipping = useMemo(() => {
    if (!addressProvince) return null;
    return calculateShippingCost(addressProvince, orderSummary.subtotal);
  }, [addressProvince, orderSummary.subtotal]);

  const displayShipping = calculatedShipping ?? orderSummary.shippingCost;
  const displayTotal = orderSummary.subtotal + displayShipping - discountAmount;

  useEffect(() => {
    if (cartState.isHydrating) return;
    
    // Para guests, pasar los items del localStorage
    // Para autenticados, la función los lee de DB
    const guestItems = !isAuthenticated && cartState.items.length > 0
      ? cartState.items.map(item => ({
          productId: item.productId,
          variantId: item.variantId ?? null,
          quantity: item.quantity,
        }))
      : undefined;

    getOrderSummary(addressProvince || undefined, guestItems).then(
      setOrderSummary,
      () => setMessage({ type: "error", text: "No se pudo cargar el resumen del pedido." }),
    );
  }, [isAuthenticated, cartState.isHydrating, cartState.items, addressProvince]);

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    if (totalItems === 0) return;
    if (!effectiveEmail) {
      setMessage({ type: "error", text: "El email es obligatorio." });
      return;
    }

    startTransition(async () => {
      setMessage(null);

      const formData = new FormData();
      formData.set("email", effectiveEmail);
      formData.set("fullName", fullName);
      formData.set("phone", phone);
      formData.set("addressLine1", addressLine1);
      formData.set("addressCity", addressCity);
      formData.set("addressProvince", addressProvince);
      formData.set("addressPostalCode", addressPostalCode);
      formData.set("mailing", String(mailing));

      // For guests, pass cart items via FormData
      if (!isAuthenticated) {
        const items = cartState.items.map((item) => ({
          productId: item.productId,
          variantId: item.variantId ?? null,
          quantity: item.quantity,
        }));
        formData.set("items", JSON.stringify(items));
      }

      if (couponCode) {
        formData.set("couponCode", couponCode);
      }
      if (promotionId !== null) {
        formData.set("promotionId", String(promotionId));
      }
      if (discountAmount > 0) {
        formData.set("discountAmount", String(discountAmount));
      }

      const result = await whatsappCheckoutAction(formData);

      if (result.success && result.whatsappUrl) {
        dispatch({ type: "CLEAR" });
        window.location.href = result.whatsappUrl;
      } else {
        setMessage({ type: "error", text: result.error ?? "Error al procesar el pedido." });
      }
    });
  }

  // Guest login prompt — shown only when there is no cart or cart is empty
  if (!session?.user && totalItems === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="max-w-sm rounded-lg border border-slate-200/10 bg-slate-900/50 p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-purple-900/40">
            <LogIn className="h-8 w-8 text-purple-400" />
          </div>
          <h1 className="text-xl font-semibold text-white">Tu carrito está vacío</h1>
          <p className="mt-2 text-sm text-white/70">Agregá productos para continuar</p>
          <Link
            href="/shop"
            className="mt-6 inline-flex w-full items-center justify-center rounded-md bg-purple-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-purple-700"
          >
            Ir a la tienda
          </Link>
        </div>
      </div>
    );
  }

  if (totalItems === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <p className="text-lg font-semibold text-white">Tu carrito está vacío</p>
          <p className="mt-2 text-sm text-white/70">Agregá productos para continuar</p>
          <Link
            href="/shop"
            className="mt-6 inline-flex items-center justify-center rounded-md bg-purple-600 px-6 py-3 text-sm font-medium text-white transition hover:bg-purple-700"
          >
            Ir a la tienda
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-lg border border-slate-200/10 bg-slate-900/50 p-8">
        <h1 className="text-2xl font-semibold text-white">Finalizar compra</h1>
        <p className="mt-1 text-sm text-white/70">{totalItems} {totalItems === 1 ? "producto" : "productos"} en tu carrito</p>

        {message && (
          <div
            className={`mt-4 rounded p-3 text-sm ${
              message.type === "success" ? "bg-green-900/30 text-green-400" : "bg-red-900/30 text-red-400"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Selector de direcciones guardadas */}
        {savedAddresses.length > 0 && (
          <div className="mt-6 space-y-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              Dirección de envío
            </h3>
            <div className="space-y-2">
              {savedAddresses.map((address) => (
                <label
                  key={address.id}
                  className={`flex items-start gap-3 rounded-lg border p-4 cursor-pointer transition ${
                    selectedAddressId === address.id
                      ? "border-purple-500 bg-purple-500/10"
                      : "border-slate-200/10 bg-slate-800/30 hover:border-slate-200/20"
                  }`}
                >
                  <input
                    type="radio"
                    name="address"
                    checked={selectedAddressId === address.id && !useNewAddress}
                    onChange={() => handleSelectAddress(address)}
                    disabled={isPending}
                    className="mt-1 h-4 w-4 rounded border-slate-200/10 text-purple-600 focus:ring-purple-500"
                  />
                  <div className="flex-1 text-sm">
                    <p className="font-medium text-white">
                      {address.fullName}
                      {address.isDefault && (
                        <span className="ml-2 text-xs text-purple-400">(Predeterminada)</span>
                      )}
                    </p>
                    <p className="text-white/70 mt-1">{address.line1}</p>
                    <p className="text-white/60 text-xs mt-1">
                      {address.city}, {address.province} - CP {address.postalCode}
                    </p>
                    <p className="text-white/60 text-xs">Tel: {address.phone}</p>
                  </div>
                </label>
              ))}
              <button
                type="button"
                onClick={handleUseNewAddress}
                className={`w-full flex items-center justify-center gap-2 rounded-lg border p-4 transition ${
                  useNewAddress
                    ? "border-purple-500 bg-purple-500/10 text-purple-400"
                    : "border-slate-200/10 bg-slate-800/30 text-white/70 hover:border-slate-200/20"
                }`}
                disabled={isPending}
              >
                <Plus className="w-4 h-4" />
                <span className="text-sm font-medium">Usar nueva dirección</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-white/80">Email</label>
            <input
              id="email"
              type="email"
              required
              value={effectiveEmail}
              onChange={e => setEmail(e.target.value)}
              disabled={isPending}
              placeholder="tu@email.com"
              className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
          </div>

          {/* Nombre + Teléfono */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="fullName" className="block text-sm font-medium text-white/80">Nombre completo</label>
              <input
                id="fullName"
                type="text"
                required
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                disabled={isPending}
                className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>
            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-white/80">Teléfono</label>
              <input
                id="phone"
                type="tel"
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                disabled={isPending}
                className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>
          </div>

          {/* Dirección de envío (solo si no hay direcciones guardadas o se seleccionó nueva) */}
          {(savedAddresses.length === 0 || useNewAddress) && (
            <>
              <div>
                <label htmlFor="addressLine1" className="block text-sm font-medium text-white/80">Dirección</label>
                <input
                  id="addressLine1"
                  type="text"
                  required
                  value={addressLine1}
                  onChange={e => setAddressLine1(e.target.value)}
                  disabled={isPending}
                  className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="addressCity" className="block text-sm font-medium text-white/80">Ciudad</label>
                  <input
                    id="addressCity"
                    type="text"
                    required
                    value={addressCity}
                    onChange={e => setAddressCity(e.target.value)}
                    disabled={isPending}
                    className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label htmlFor="addressProvince" className="block text-sm font-medium text-white/80">Provincia</label>
                  <ProvinceSelect
                    value={addressProvince}
                    onChange={setAddressProvince}
                    disabled={isPending}
                  />
                </div>
                <div>
                  <label htmlFor="addressPostalCode" className="block text-sm font-medium text-white/80">Código postal</label>
                  <input
                    id="addressPostalCode"
                    type="text"
                    required
                    value={addressPostalCode}
                    onChange={e => setAddressPostalCode(e.target.value)}
                    disabled={isPending}
                    className="mt-1 w-full rounded-md border border-slate-200/10 bg-slate-800/50 px-3 py-1.5 text-sm text-white placeholder:text-white/30 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex items-start gap-3 rounded-md border border-slate-200/10 p-3">
            <input
              type="checkbox"
              id="mailing"
              checked={mailing}
              onChange={(e) => setMailing(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-200/10 text-purple-600 focus:ring-purple-500"
              disabled={isPending}
            />
            <label htmlFor="mailing" className="text-sm text-white/70">
              Recibir ofertas exclusivas y promociones por email
            </label>
          </div>

          {/* Checkbox para guardar dirección nueva */}
          {useNewAddress && (
            <div className="flex items-start gap-3 rounded-md border border-slate-200/10 p-3">
              <input
                type="checkbox"
                id="saveAddress"
                checked={saveAddress}
                onChange={(e) => setSaveAddress(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-200/10 text-purple-600 focus:ring-purple-500"
                disabled={isPending}
              />
              <label htmlFor="saveAddress" className="text-sm text-white/70">
                Guardar esta dirección para futuras compras
              </label>
            </div>
          )}

          {/* Cupón de descuento */}
          <div className="mt-6">
            <CouponInput
              onCouponApplied={(code, discount, promoId) => {
                setCouponCode(code);
                setDiscountAmount(discount);
                setPromotionId(promoId);
              }}
              onCouponRemoved={() => {
                setCouponCode(null);
                setDiscountAmount(0);
                setPromotionId(null);
              }}
            />
          </div>

          <div className="mt-4 rounded-lg border border-slate-200/10 bg-slate-800/30 p-3">
            <h3 className="text-sm font-semibold text-white mb-2">Resumen del pedido</h3>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-white/70">
                <span>Subtotal ({orderSummary.itemCount} {orderSummary.itemCount === 1 ? "producto" : "productos"})</span>
                <span>${orderSummary.subtotal.toLocaleString("es-AR")}</span>
              </div>
              <div className="flex justify-between text-white/40">
                <span>Envío {addressProvince ? `a ${addressProvince}` : " sin calcular"}</span>
                <span>{displayShipping === 0 ? "Gratis" : `$${displayShipping.toLocaleString("es-AR")}`}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-green-400">
                  <span>Descuento {couponCode && `(${couponCode})`}</span>
                  <span>-${discountAmount.toLocaleString("es-AR")}</span>
                </div>
              )}
              {addressProvince && displayShipping === 0 && (
                <p className="text-xs text-purple-400">
                  ¡Envío gratis en compras superiores a ${FREE_SHIPPING_THRESHOLD.toLocaleString("es-AR")}!
                </p>
              )}
              {addressProvince && displayShipping > 0 && (
                <p className="text-xs text-purple-400">
                  ¡Envío gratis en compras superiores a ${FREE_SHIPPING_THRESHOLD.toLocaleString("es-AR")}!
                </p>
              )}
              {!addressProvince && (
                <p className="text-xs text-white/50">
                  Seleccioná una provincia para calcular el envío
                </p>
              )}
              <div className="flex justify-between text-white font-bold text-base pt-2 border-t border-slate-200/10">
                <span>Total</span>
                <span>${displayTotal.toLocaleString("es-AR")}</span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || totalItems === 0 || !addressProvince || !effectiveEmail}
            className="w-full rounded-md bg-green-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 mt-4"
          >
            {isPending ? "Procesando..." : `Confirmar pedido por WhatsApp — $${displayTotal.toLocaleString("es-AR")}`}
          </button>
        </form>

        {cartState.isHydrating && (
          <p className="mt-4 text-center text-sm text-white/50">Cargando carrito...</p>
        )}
      </div>
    </div>
  );
}
