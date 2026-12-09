---
name: typescript-code-quality
description: "Trigger: code quality, TypeScript, type safety, lint errors, refactoring, strict mode. Enforce strict typing, eliminate any/console, and apply Next.js best practices in hexagonal Next.js architecture."
license: Apache-2.0
metadata:
  author: "titania-team"
  version: "1.0"
---

# TypeScript Code Quality

Enforce strict TypeScript typing, clean logging, and Next.js App Router best practices across the hexagonal architecture (`app/` -> `application/` -> `domain/` -> `infrastructure/`).

## Activation Contract

Apply this skill when:
- Writing or refactoring TypeScript/Next.js code in any hexagonal layer.
- Fixing lint errors, type errors, or code quality issues.
- Reviewing PRs for type safety or console noise.
- Adding new domain entities, use cases, or infrastructure adapters.

## Hard Rules

### Rule 1: No console statements in production code

**PROHIBITED:** `console.log`, `console.warn`, `console.error` in `app/`, `domain/`, `application/`, `infrastructure/`, `components/`.

**PERMITTED:** Only in `scripts/`, test files (`*.test.ts`, `*.spec.ts`), and error boundaries using a dedicated logger.

**Logger pattern:**

```ts
// domain/services/logger.ts
export interface Logger {
  debug(msg: string, meta?: Record<string, unknown>): void;
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, error?: unknown): void;
}
```

**INCORRECT:**
```ts
// app/products/page.tsx
export default async function ProductsPage() {
  console.log("Fetching products"); // BANNED
  const products = await getProducts();
  return <ProductList items={products} />;
}
```

**CORRECT:**
```ts
// app/products/page.tsx
import { logger } from "@/infrastructure/logging/logger";

export default async function ProductsPage() {
  logger.info("Fetching products");
  const products = await getProducts();
  return <ProductList items={products} />;
}
```

---

### Rule 2: No `as any` — use proper typing

**PROHIBITED:** `as any`, `: any` in function signatures, interfaces, or type annotations.

**Patterns:**
- Use `unknown` + type guards for external data (API responses, user input).
- Use branded types for domain IDs.
- Escape hatch: `eslint-disable-next-line @typescript-eslint/no-explicit-any` with a comment justifying why.

**Branded type pattern:**
```ts
// domain/value-objects/ids.ts
type Brand<T, B extends string> = T & { __brand: B };
export type ProductId = Brand<string, "ProductId">;
export type UserId = Brand<string, "UserId">;
```

**INCORRECT:**
```ts
function processOrder(data: any): any {
  return data as any;
}
```

**CORRECT:**
```ts
interface OrderInput {
  productId: ProductId;
  quantity: number;
}

function processOrder(data: unknown): OrderResult {
  if (!isOrderInput(data)) throw new InvalidOrderError(data);
  return orderRepository.create(data);
}

function isOrderInput(value: unknown): value is OrderInput {
  return (
    typeof value === "object" &&
    value !== null &&
    "productId" in value &&
    "quantity" in value
  );
}
```

---

### Rule 3: No `@ts-ignore` or `@ts-nocheck`

**PROHIBITED:** `// @ts-ignore`, `// @ts-nocheck`, `// @ts-expect-error` (unless part of a migration plan with tracking issue).

**Migration path:** Fix the type, or use `unknown` + guard.

**INCORRECT:**
```ts
// @ts-ignore — temporary fix
const user = getUserFromExternalLib();
```

**CORRECT:**
```ts
const raw = getUserFromExternalLib();
const user = parseUser(raw); // unknown -> User via guard
```

---

### Rule 4: Next.js component best practices

**Rules:**
- Use `next/image` `<Image />` instead of `<img>`.
- Minimize `'use client'` boundary — prefer Server Components by default.
- Pass serializable props to client components.

**INCORRECT:**
```tsx
"use client"; // Entire page is client — unnecessary

export default function ProductPage() {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch("/api/product").then(r => r.json()).then(setData);
  }, []);
  return <img src={data.image} alt="product" />;
}
```

**CORRECT:**
```tsx
// app/product/[id]/page.tsx — Server Component (default)
import { Image } from "next/image";
import { AddToCartButton } from "./add-to-cart-button"; // client island

export default async function ProductPage({ params }: { params: { id: string } }) {
  const product = await getProduct(params.id);
  return (
    <div>
      <Image src={product.image} alt={product.name} width={400} height={400} />
      <AddToCartButton productId={product.id} />
    </div>
  );
}
```

---

### Rule 5: Import hygiene

**Rules:**
- No unused imports.
- Use path aliases consistently (`@/*` maps to project root).
- Barrel exports (`index.ts`) at each hexagonal layer boundary.

**INCORRECT:**
```ts
import { Product } from "../../domain/entities/product";
import { UnusedHelper } from "./utils";
```

**CORRECT:**
```ts
import { Product } from "@/domain/entities";
// UnusedHelper removed
```

**Barrel export pattern:**
```ts
// domain/entities/index.ts
export { Product } from "./product";
export { Category } from "./category";
```

---

### Rule 6: Error handling patterns

**Rules:**
- Domain errors as classes with error codes.
- Use `unknown` in catch blocks + type narrowing.
- Use Result pattern for operations that can fail without throwing.

**INCORRECT:**
```ts
try {
  await orderRepo.save(order);
} catch (e: any) {
  console.error("Failed", e.message);
}
```

**CORRECT:**
```ts
// domain/errors/domain-error.ts
export class DomainError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

// application/use-cases/create-order.ts
import { DomainError } from "@/domain/errors";

type Result<T> = { ok: true; value: T } | { ok: false; error: DomainError };

async function createOrder(input: OrderInput): Promise<Result<Order>> {
  try {
    const order = await orderRepo.save(input);
    return { ok: true, value: order };
  } catch (error: unknown) {
    if (error instanceof DomainError) {
      return { ok: false, error };
    }
    return { ok: false, error: new DomainError("UNKNOWN", "Unexpected error") };
  }
}
```

---

### Rule 7: Function signature quality

**Rules:**
- Max 3 parameters. Use an object parameter for >3.
- Explicit return types on all public functions.
- No nested ternaries — extract to `if/else` or early returns.

**INCORRECT:**
```ts
export function calculateDiscount(price, quantity, customerType, isHoliday, coupon) {
  return customerType === "VIP"
    ? isHoliday
      ? price * quantity * 0.7
      : price * quantity * 0.8
    : price * quantity;
}
```

**CORRECT:**
```ts
interface DiscountParams {
  price: number;
  quantity: number;
  customerType: CustomerType;
  isHoliday: boolean;
  coupon?: Coupon;
}

export function calculateDiscount(params: DiscountParams): number {
  const { price, quantity, customerType, isHoliday } = params;
  const base = price * quantity;

  if (customerType === "VIP" && isHoliday) return base * 0.7;
  if (customerType === "VIP") return base * 0.8;
  return base;
}
```

## Decision Gates

| Situation | Action |
|-----------|--------|
| Need to log in production code | Use `Logger` interface from infrastructure |
| External data with unknown shape | `unknown` + type guard function |
| Need to suppress a type error | Fix the type first; escape hatch only with justified comment |
| Component needs interactivity | Extract minimal `'use client'` island |
| Function has >3 params | Refactor to object parameter |

## Execution Steps

1. Scan the file for `console.*`, `as any`, `: any`, `@ts-ignore`.
2. Replace console calls with `logger.*` from the infrastructure layer.
3. Replace `any` with proper types, `unknown` + guards, or branded types.
4. Ensure components use Server Components by default; minimize `'use client'`.
5. Verify imports use `@/*` aliases and no unused imports remain.
6. Wrap catch blocks with `unknown` and narrow the error type.
7. Refactor function signatures exceeding 3 parameters to object params.
8. Run `npm run lint` and `npm run typecheck` to validate.

## Output Contract

After applying this skill:
- Zero `console.*` in production source directories.
- Zero `as any` / `: any` without justified escape-hatch comments.
- Zero `@ts-ignore` / `@ts-nocheck`.
- All public functions have explicit return types.
- Components follow Server Component-first pattern.
- Lint and typecheck pass with reduced error count.

## References

- `docs/hexagonal-architecture.md` — layer boundaries and import rules.
- `docs/nextjs-conventions.md` — App Router patterns and `'use client'` guidelines.
