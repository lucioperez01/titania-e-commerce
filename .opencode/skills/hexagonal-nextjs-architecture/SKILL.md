---
name: hexagonal-nextjs-architecture
description: Strict hexagonal architecture rules for Next.js App Router. Enforces layer separation and prevents direct DB access from HTTP handlers.
triggers:
  - route.ts
  - server actions
  - repository imports
  - PrismaClient
---

# Hexagonal Architecture Rules — Next.js App Router

This project follows **hexagonal (ports & adapters) architecture**. The layers are:

```
app/              → Delivery (HTTP handlers: route.ts, Server Actions)
application/      → Application (Use Cases / Interactors)
domain/           → Domain (Entities, Value Objects, Domain Services)
infrastructure/   → Adapters (Repositories, PrismaClient, external services)
```

---

## Rule 1: NO direct DB access from HTTP handlers

**PROHIBITED**: Importing repositories or `PrismaClient` directly from `route.ts` or Server Actions.

### INCORRECT

```typescript
// app/api/orders/route.ts — WRONG
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export async function POST(req: Request) {
  const body = await req.json();
  const order = await prisma.order.create({ data: body });
  return Response.json(order);
}
```

### CORRECT

```typescript
// app/api/orders/route.ts — RIGHT
import { z } from 'zod';
import { CreateOrderUseCase } from '@/application/use-cases/create-order';
import { OrderRepository } from '@/infrastructure/repositories/order-repository';

const createOrderSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
});

export async function POST(req: Request) {
  const body = await req.json();
  const validated = createOrderSchema.parse(body);

  const session = await getSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const useCase = new CreateOrderUseCase(new OrderRepository());
  const order = await useCase.execute({ ...validated, userId: session.userId });

  return Response.json(order, { status: 201 });
}
```

---

## Rule 2: HTTP handlers ONLY validate, authenticate, and delegate

`route.ts` files must do exactly three things:
1. **Validate input** with Zod schemas
2. **Verify session/auth**
3. **Delegate to a Use Case** from `application/`

No business logic. No DB queries. No entity construction.

---

## Rule 3: Server Actions follow the same rules

Server Actions are NOT exempt from architecture. They must:
1. Validate input with Zod
2. Verify session
3. Delegate to Application Layer

### INCORRECT

```typescript
// app/actions/update-profile.ts — WRONG
'use server';
import { prisma } from '@/lib/prisma';

export async function updateProfile(formData: FormData) {
  await prisma.user.update({
    where: { id: formData.get('id') },
    data: { name: formData.get('name') },
  });
}
```

### CORRECT

```typescript
// app/actions/update-profile.ts — RIGHT
'use server';
import { z } from 'zod';
import { UpdateProfileUseCase } from '@/application/use-cases/update-profile';
import { UserRepository } from '@/infrastructure/repositories/user-repository';

const schema = z.object({
  id: z.string().uuid(),
  name: z.string().min(2).max(100),
});

export async function updateProfile(formData: FormData) {
  const validated = schema.parse({
    id: formData.get('id'),
    name: formData.get('name'),
  });

  const session = await getSession();
  if (!session) throw new Error('Unauthorized');

  const useCase = new UpdateProfileUseCase(new UserRepository());
  return useCase.execute(validated);
}
```

---

## Rule 4: NO entity instantiation with invalid IDs

**PROHIBITED**: Creating entities with negative IDs, `0`, `null`, or `undefined` as identifiers.

### INCORRECT

```typescript
const user = new User(0, 'John');
const order = new Order(-1, userId, items);
const product = new Product(null, 'Widget');
```

### CORRECT

```typescript
const user = new User(crypto.randomUUID(), 'John');
const order = new Order(generateId(), userId, items);
```

---

## Rule 5: NO overwriting automatic timestamps

**PROHIBITED**: Setting `createdAt` or `updatedAt` manually. Let Prisma handle them via schema defaults.

### INCORRECT

```typescript
await prisma.order.create({
  data: {
    total: 100,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
});
```

### CORRECT

```typescript
await prisma.order.create({
  data: { total: 100 },
});
```

---

## Rule 6: NO redundant DB roundtrips

**PROHIBITED**: Fetching data to validate, then fetching it again to operate. Combine into a single query or transaction.

### INCORRECT

```typescript
const product = await prisma.product.findUnique({ where: { id } });
if (!product) throw new NotFoundError();
if (product.stock < quantity) throw new Error('No stock');

const order = await prisma.order.create({ data: { productId: id, quantity } });
const updated = await prisma.product.update({ where: { id }, data: { stock: { decrement: quantity } } });
```

### CORRECT

```typescript
const [order] = await prisma.$transaction(async (tx) => {
  const product = await tx.product.findUniqueOrThrow({ where: { id } });
  if (product.stock < quantity) throw new ConflictError('Insufficient stock');

  await tx.product.update({ where: { id }, data: { stock: { decrement: quantity } } });
  return tx.order.create({ data: { productId: id, quantity, userId } });
});
```
