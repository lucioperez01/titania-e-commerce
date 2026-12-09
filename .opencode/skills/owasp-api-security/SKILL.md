---
name: owasp-api-security
description: OWASP API security rules: input validation, authorization, concurrency, and semantic HTTP responses.
triggers:
  - API endpoint
  - security
  - validation
  - authorization
  - IDOR
---

# OWASP API Security Rules

## Rule 1: Strict input validation with Zod

**ALL** inputs must be validated with Zod schemas. Never trust client data.

### Zod schema example

```typescript
import { z } from 'zod';

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(100),
  age: z.number().int().min(0).max(150).optional(),
  role: z.enum(['customer', 'admin']).default('customer'),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
```

### Usage in route handler

```typescript
import { z } from 'zod';
import { createUserSchema } from '@/application/schemas/user';

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const result = createUserSchema.safeParse(body);
  if (!result.success) {
    return Response.json(
      { error: 'Validation failed', details: result.error.flatten() },
      { status: 400 }
    );
  }

  const validated: CreateUserInput = result.data;
  // proceed with use case...
}
```

---

## Rule 2: Explicit ownership/authorization checks (IDOR prevention)

**ALWAYS** verify the authenticated user owns the resource before reading, updating, or deleting.

### IDOR vulnerability — WRONG

```typescript
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  await prisma.order.delete({ where: { id: params.id } });
  return new Response(null, { status: 204 });
}
```

### IDOR protection — CORRECT

```typescript
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const order = await prisma.order.findUnique({ where: { id: params.id } });
  if (!order) return Response.json({ error: 'Not found' }, { status: 404 });

  if (order.userId !== session.userId) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  await prisma.order.delete({ where: { id: params.id } });
  return new Response(null, { status: 204 });
}
```

---

## Rule 3: Concurrency and race condition handling

Use transactions and optimistic locking for write operations that depend on current state.

### Race condition — WRONG

```typescript
const product = await prisma.product.findUnique({ where: { id } });
if (product.stock < quantity) return Response.json({ error: 'No stock' }, { status: 409 });
await prisma.product.update({ where: { id }, data: { stock: { decrement: quantity } } });
```

### Safe with transaction — CORRECT

```typescript
try {
  await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id } });
    if (product.stock < quantity) {
      throw new ConflictError('Insufficient stock');
    }
    await tx.product.update({
      where: { id },
      data: { stock: { decrement: quantity } },
    });
  });
} catch (error) {
  if (error instanceof ConflictError) {
    return Response.json({ error: error.message }, { status: 409 });
  }
  return Response.json({ error: 'Internal error' }, { status: 500 });
}
```

---

## Rule 4: Semantic HTTP responses (mandatory)

| Status | Meaning                | When to use                              |
|--------|------------------------|------------------------------------------|
| `400`  | Bad Request            | Zod validation failed, malformed JSON    |
| `401`  | Unauthorized           | No session / not logged in               |
| `403`  | Forbidden              | Authenticated but lacks permission (IDOR)|
| `404`  | Not Found              | Resource does not exist                  |
| `409`  | Conflict               | Duplicate, concurrency, stock depleted   |
| `200`  | OK                     | Successful GET, PUT, PATCH               |
| `201`  | Created                | Successful POST creating a resource      |
| `204`  | No Content             | Successful DELETE                        |

### Response template

```typescript
import { NextResponse } from 'next/server';

function apiError(message: string, status: number, details?: unknown) {
  return Response.json({ error: message, ...(details && { details }) }, { status });
}

function apiSuccess(data: unknown, status = 200) {
  return Response.json(data, { status });
}
```

### Full example

```typescript
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return apiError('Unauthorized', 401);

  const body = await req.json().catch(() => null);
  if (!body) return apiError('Invalid JSON', 400);

  const result = updateSchema.safeParse(body);
  if (!result.success) return apiError('Validation failed', 400, result.error.flatten());

  const resource = await prisma.resource.findUnique({ where: { id: params.id } });
  if (!resource) return apiError('Not found', 404);

  if (resource.userId !== session.userId) return apiError('Forbidden', 403);

  const updated = await prisma.resource.update({
    where: { id: params.id },
    data: result.data,
  });

  return apiSuccess(updated);
}
```
